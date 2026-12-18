#!/usr/bin/env node
/*
 * SkyLog preview capture
 * Launches headless Chrome through the DevTools protocol, renders a page and
 * writes a pixel-accurate PNG. Also prints layout metrics and an optional
 * JavaScript evaluation result for design/QA checks.
 *
 * Usage:
 *   node scripts/capture.mjs --url "file:///.../index.html?demo=1" \
 *     --out preview/desktop.png --width 1440 --height 900 --dpr 2 --full-page
 *
 * Options:
 *   --mobile       emulate a mobile viewport (touch, mobile media features)
 *   --full-page    expand the viewport to the full document height
 *   --eval "expr"  evaluate an expression after load and print the JSON result
 *   --wait 1500    extra settle time in ms (default 1400)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';

const args = parseArgs(process.argv.slice(2));
if (!args.url || !args.out) {
  console.error('capture.mjs requires --url and --out');
  process.exit(2);
}

const CHROME =
  args.chrome ||
  process.env.SKYLOG_CHROME ||
  'C:/Program Files/Google/Chrome/Application/chrome.exe';
const width = Number(args.width || 1440);
const height = Number(args.height || 900);
const dpr = Number(args.dpr || 2);
const mobile = args.mobile === true || args.mobile === 'true';
const fullPage = args['full-page'] === true || args['full-page'] === 'true';
const waitMs = Number(args.wait || 1400);
const profileArg = args.profile ? path.resolve(String(args.profile)) : null;
const profileDir = profileArg || mkdtempSync(path.join(tmpdir(), 'skylog-cdp-'));
if (profileArg) mkdirSync(profileDir, { recursive: true });
const outPath = path.resolve(String(args.out));

// A reused profile may contain the previous run's DevToolsActivePort; remove
// it before launch so we never read a stale port.
try {
  rmSync(path.join(profileDir, 'DevToolsActivePort'), { force: true });
} catch (err) {
  // ignore
}

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-crash-reporter',
    '--disable-breakpad',
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    `--user-data-dir=${profileDir}`,
    '--window-size=1440,900',
    'about:blank'
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] }
);

let stderr = '';
chrome.stderr.on('data', (chunk) => {
  stderr += chunk.toString();
});
let ws = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  // Wait for the DevTools port file.
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  let port = null;
  for (let i = 0; i < 150; i++) {
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0]) {
        port = Number(lines[0]);
        break;
      }
    }
    await sleep(100);
  }
  if (!port) throw new Error('Chrome did not expose a DevTools port.\n' + stderr);

  let targets = [];
  for (let i = 0; i < 50; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      targets = await response.json();
      if (targets.some((target) => target.type === 'page')) break;
    } catch (err) {
      // Chrome may still be starting.
    }
    await sleep(100);
  }
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('No page target found.\n' + stderr);

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('DevTools WebSocket failed')), { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch (err) {
      return;
    }
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text || 'Evaluation failed');
    }
    return result.result ? result.result.value : undefined;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height
  });
  if (mobile) {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }

  await send('Page.navigate', { url: String(args.url) });

  // Wait until the document and its scripts have finished loading.
  let ready = false;
  for (let i = 0; i < 120; i++) {
    await sleep(100);
    try {
      ready = await evaluate('document.readyState === "complete"');
    } catch (err) {
      ready = false;
    }
    if (ready) break;
  }
  await sleep(waitMs);

  const pageHeight = await evaluate(
    'Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)'
  );
  const pageWidth = await evaluate(
    'Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0)'
  );

  if (fullPage) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: pageHeight,
      deviceScaleFactor: dpr,
      mobile,
      screenWidth: width,
      screenHeight: pageHeight
    });
    await sleep(450);
  }

  const finalHeight = fullPage
    ? await evaluate(
        'Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)'
      )
    : height;

  if (fullPage && finalHeight !== pageHeight) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: finalHeight,
      deviceScaleFactor: dpr,
      mobile,
      screenWidth: width,
      screenHeight: finalHeight
    });
    await sleep(350);
  }

  const metrics = await evaluate(`JSON.stringify({
    title: document.title,
    mode: document.documentElement.getAttribute('data-mode'),
    dataPageHeight: document.documentElement.getAttribute('data-page-height'),
    scrollHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
    scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    dpr: window.devicePixelRatio,
    stat24: (document.getElementById('stat24') || {}).textContent,
    stat168: (document.getElementById('stat168') || {}).textContent,
    statMonth: (document.getElementById('statMonth') || {}).textContent,
    recordsCount: (document.getElementById('recordsCount') || {}).textContent
  })`);

  let evalResult;
  const evalExpression = args['eval-file']
    ? readFileSync(path.resolve(String(args['eval-file'])), 'utf8')
    : args.eval;
  if (evalExpression) {
    evalResult = await evaluate(String(evalExpression));
  }

  // Optional real mouse hover sequence (used to preview/verify hover states).
  // Example: --hover-selectors ".stat-168;.week-row:last-child .week-seg:last-child"
  const hoverSelectors = args['hover-selectors']
    ? String(args['hover-selectors'])
        .split(';')
        .map((selector) => selector.trim())
        .filter(Boolean)
    : [];
  for (const selector of hoverSelectors) {
    const point = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), width: Math.round(r.width), height: Math.round(r.height) };
    })()`);
    if (!point) throw new Error('Hover target not found: ' + selector);
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: point.x,
      y: point.y,
      button: 'none',
      buttons: 0,
      pointerType: 'mouse'
    });
    await sleep(Number(args['hover-wait'] || 450));
  }

  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false
  });
  writeFileSync(outPath, Buffer.from(shot.data, 'base64'));

  let browserVersion = null;
  try {
    browserVersion = await evaluate('navigator.userAgent');
  } catch (err) {
    browserVersion = null;
  }

  console.log(
    JSON.stringify(
      {
        out: outPath,
        requested: { width, height, dpr, mobile, fullPage },
        measuredBeforeFullPage: { pageWidth, pageHeight },
        metrics: JSON.parse(metrics),
        userAgent: browserVersion,
        evalResult: evalResult === undefined ? null : evalResult
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('CAPTURE FAILED:', err && err.message ? err.message : err);
    if (stderr) console.error(stderr.split(/\r?\n/).slice(-8).join('\n'));
    process.exitCode = 1;
  })
  .finally(async () => {
    if (ws) {
      try {
        ws.close();
      } catch (err) {
        // ignore
      }
    }
    try {
      chrome.kill();
    } catch (err) {
      // ignore
    }
    await sleep(250);
    if (!profileArg) {
      try {
        rmSync(profileDir, { recursive: true, force: true });
      } catch (err) {
        // Chrome may still release files momentarily.
      }
    }
  });

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      result[key] = true;
    } else {
      result[key] = next;
      i++;
    }
  }
  return result;
}
