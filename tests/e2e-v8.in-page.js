/*
 * SkyLog V8 E2E: Baidu Tongji analytics wiring + privacy disclosure.
 *
 * Runs on localhost, where analytics is intentionally NOT loaded (so local
 * previews and automated tests do not inflate the public dashboard). The
 * same checks also pass on the live site when opened with ?noanalytics=1.
 */
(async () => {
  const results = [];
  const check = (name, pass, detail) => {
    results.push({ name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const q = (selector) => document.querySelector(selector);
  const flat = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  const script = q('#baidu-tongji');
  const source = script ? script.textContent || '' : '';
  const note = q('#analyticsNote');

  try {
    await sleep(800);

    check(
      'Baidu Tongji snippet is placed in <head> with the expected site ID',
      Boolean(script) &&
        document.head.contains(script) &&
        source.includes('https://hm.baidu.com/hm.js?00725af34482014e3c2e28360eb4e95b') &&
        source.includes('hm.async = true'),
      { inHead: Boolean(script) && document.head.contains(script), src: script && script.getAttribute('src') }
    );

    check(
      'analytics source keeps local previews and ?noanalytics=1 opt-out out of the count',
      source.includes('host === "localhost"') &&
        source.includes('host === "127.0.0.1"') &&
        source.includes('location.protocol === "file:"') &&
        source.includes('[?&]noanalytics=1'),
      { hasLocalGuard: source.includes('localhost'), hasOptOut: source.includes('noanalytics=1') }
    );

    check(
      'Baidu queue object _hmt is initialized before the async script loads',
      Array.isArray(window._hmt),
      { type: typeof window._hmt, isArray: Array.isArray(window._hmt) }
    );

    check(
      'this local preview does not request hm.baidu.com (no test traffic in dashboard)',
      document.querySelectorAll('script[src*="hm.baidu.com"]').length === 0,
      { externalScripts: Array.from(document.querySelectorAll('script[src*="hm.baidu.com"]')).map((el) => el.src) }
    );

    check(
      'footer discloses the visit counter and states it does not read flight records',
      Boolean(note) &&
        flat(note.textContent) === '访问统计：百度统计' &&
        (note.getAttribute('title') || '').includes('不读取') &&
        (note.getAttribute('title') || '').includes('飞行记录'),
      { text: note && flat(note.textContent), title: note && note.getAttribute('title') }
    );

    check(
      'analytics disclosure is visible in the footer without horizontal overflow',
      Boolean(note) &&
        note.getClientRects().length > 0 &&
        document.documentElement.scrollWidth <= window.innerWidth &&
        Boolean(window.SkyLog && window.SkyLog.app),
      { visible: Boolean(note) && note.getClientRects().length > 0, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }
    );
  } catch (err) {
    results.push({ name: 'unexpected script error', pass: false, detail: String((err && err.stack) || err) });
  }

  return JSON.stringify(results, null, 2);
})()
