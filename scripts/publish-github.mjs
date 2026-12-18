#!/usr/bin/env node
/*
 * SkyLog · one-command GitHub Pages publisher
 *
 * Uses a GitHub Personal Access Token (classic, `repo` scope is enough) to:
 *   1. create (or reuse) a public repository under the authenticated user
 *   2. upload the whole project snapshot (except tools/, state, temp files)
 *   3. create a commit on `main`
 *   4. enable GitHub Pages and wait for the first build
 *
 * Re-running the script updates the same repository and Pages URL.
 *
 * Usage (PowerShell):
 *   $env:GITHUB_TOKEN = 'ghp_...'
 *   node scripts/publish-github.mjs --repo hangji-skylog
 *
 * Options:
 *   --repo <name>      repository name (default: from deploy-state.json or "hangji-skylog")
 *   --branch <name>    default "main"
 *   --message <text>   commit message
 *   --dry-run          list files that would be uploaded and exit
 *   --force            allow adopting an existing non-empty repo (only if you are sure)
 *   --no-wait          don't poll the public Pages URL
 *
 * The token is read from GITHUB_TOKEN (or GH_TOKEN) and is never printed.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = parseArgs(process.argv.slice(2));
const API = 'https://api.github.com';
const REPO_DESCRIPTION = '航迹 SkyLog · 飞行时间日志（GitHub Pages）';
const BRANCH = args.branch || 'main';
const STATE_FILE = path.join(ROOT, 'deploy-state.json');
const EXCLUDED_DIRS = new Set(['tools', 'node_modules', 'dist', '.git', '.github']);
const EXCLUDED_FILES = new Set(['deploy-state.json', '.DS_Store', 'Thumbs.db']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const bytes = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';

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

function collectFiles(dir = ROOT) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (EXCLUDED_FILES.has(name)) continue;
    const abs = path.join(dir, name);
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    if (rel.startsWith('preview/_')) continue;
    const stat = statSync(abs);
    if (stat.isDirectory()) {
      if (EXCLUDED_DIRS.has(name)) continue;
      out.push(...collectFiles(abs));
    } else if (stat.isFile()) {
      if (name.endsWith('.log')) continue;
      out.push({ path: rel, abs, size: stat.size });
    }
  }
  return out;
}

function loadState() {
  try {
    if (existsSync(STATE_FILE)) return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  } catch (err) {
    // Ignore corrupt local state; explicit --repo will be used.
  }
  return null;
}

const files = collectFiles();
const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

if (args['dry-run']) {
  console.log('Files that would be uploaded (' + files.length + ', ' + bytes(totalBytes) + '):');
  for (const file of files) console.log('  ' + file.path + '  (' + bytes(file.size) + ')');
  process.exit(0);
}

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!token) {
  console.error('Missing token. Set GITHUB_TOKEN (classic Personal Access Token with repo scope) and run again.');
  console.error('On PowerShell:  $env:GITHUB_TOKEN = "ghp_..." ; node scripts/publish-github.mjs');
  process.exit(2);
}

function headers() {
  return {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'skylog-publisher'
  };
}

async function request(method, route, body, options = {}) {
  const allow404 = Boolean(options.allow404);
  const retries = options.retries == null ? 3 : options.retries;
  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(API + route, {
        method,
        headers: {
          ...headers(),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(60000)
      });
      if (response.status === 404 && allow404) return null;
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch (err) {
        data = null;
      }
      if (!response.ok) {
        const error = new Error(
          method + ' ' + route + ' → ' + response.status + ': ' + ((data && data.message) || text.slice(0, 240))
        );
        error.status = response.status;
        error.data = data;
        if (response.status >= 500 && attempt < retries) {
          lastError = error;
          await sleep(1500 * attempt);
          continue;
        }
        throw error;
      }
      return data;
    } catch (err) {
      if (err.status && err.status < 500) throw err;
      lastError = err;
      if (attempt >= retries) break;
      await sleep(1500 * attempt);
    }
  }
  throw lastError;
}

async function pageIsLive(url, expectedText) {
  try {
    const response = await fetch(url + (url.includes('?') ? '&' : '?') + 'deploy=' + Date.now(), {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'skylog-publisher' }
    });
    if (!response.ok) return false;
    const html = await response.text();
    return html.includes(expectedText);
  } catch (err) {
    return false;
  }
}

async function main() {
  const state = loadState();
  const user = await request('GET', '/user');
  const owner = args.owner || user.login;
  if (owner.toLowerCase() !== user.login.toLowerCase()) {
    throw new Error(
      'This script publishes under the authenticated user (' + user.login + '). For another owner/org, create the repo manually and pass matching credentials.'
    );
  }

  let repoName = args.repo ? String(args.repo) : state && state.owner === user.login && state.repo ? state.repo : 'hangji-skylog';
  if (!/^[A-Za-z0-9._-]+$/.test(repoName)) throw new Error('Invalid repository name: ' + repoName);

  let repo = await request('GET', '/repos/' + owner + '/' + repoName, undefined, { allow404: true });
  if (!repo) {
    repo = await request('POST', '/user/repos', {
      name: repoName,
      description: REPO_DESCRIPTION,
      private: false,
      auto_init: false,
      has_issues: true,
      has_projects: false,
      has_wiki: false
    });
    console.log('Created public repository: ' + repo.html_url);
  } else {
    const looksLikeOurs = repo.description === REPO_DESCRIPTION;
    if (!looksLikeOurs && repo.size > 0 && !args.force) {
      throw new Error(
        'Repository ' + owner + '/' + repoName + ' already exists and is not this project. Pick another --repo name, or rerun with --force only if you are sure it is safe to replace its contents.'
      );
    }
    if (!repo.permissions || !repo.permissions.push) {
      throw new Error('The token cannot push to ' + owner + '/' + repoName + '.');
    }
    console.log('Updating existing repository: ' + repo.html_url);
  }

  // A freshly created GitHub repository has no git objects yet. Both the ref
  // endpoint and blob uploads answer 409 "Git Repository is empty"; the git
  // data API cannot be used until there is an initial commit. Bootstrap the
  // empty repo through the Contents API (which is allowed to create the first
  // commit), then continue with the normal tree/commit flow.
  let ref = null;
  try {
    ref = await request('GET', '/repos/' + owner + '/' + repoName + '/git/ref/heads/' + encodeURIComponent(BRANCH), undefined, { allow404: true });
  } catch (err) {
    if (!(err && err.status === 409 && /empty/i.test(String(err.message)))) throw err;
    console.log('Empty repository detected; creating the initial commit…');
    await request('PUT', '/repos/' + owner + '/' + repoName + '/contents/.nojekyll', {
      message: 'Initialize GitHub Pages repository',
      content: Buffer.from('\n').toString('base64')
    });
    ref = await request('GET', '/repos/' + owner + '/' + repoName + '/git/ref/heads/' + encodeURIComponent(BRANCH));
  }

  console.log('Uploading ' + files.length + ' files (' + bytes(totalBytes) + ')…');
  const treeEntries = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const content = readFileSync(file.abs);
    const blob = await request('POST', '/repos/' + owner + '/' + repoName + '/git/blobs', {
      content: content.toString('base64'),
      encoding: 'base64'
    });
    treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
    if ((i + 1) % 5 === 0 || i === files.length - 1) console.log('  uploaded ' + (i + 1) + '/' + files.length);
  }

  const tree = await request('POST', '/repos/' + owner + '/' + repoName + '/git/trees', { tree: treeEntries });
  const message = args.message || 'Publish SkyLog · ' + new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const commitBody = { message: message, tree: tree.sha };
  if (ref) commitBody.parents = [ref.object.sha];
  const commit = await request('POST', '/repos/' + owner + '/' + repoName + '/git/commits', commitBody);

  if (ref) {
    await request('PATCH', '/repos/' + owner + '/' + repoName + '/git/refs/heads/' + encodeURIComponent(BRANCH), {
      sha: commit.sha,
      force: false
    });
  } else {
    await request('POST', '/repos/' + owner + '/' + repoName + '/git/refs', {
      ref: 'refs/heads/' + BRANCH,
      sha: commit.sha
    });
  }
  console.log('Committed ' + commit.sha.slice(0, 7) + ' on ' + BRANCH + '.');

  let pages = await request('GET', '/repos/' + owner + '/' + repoName + '/pages', undefined, { allow404: true });
  if (!pages) {
    pages = await request('POST', '/repos/' + owner + '/' + repoName + '/pages', {
      source: { branch: BRANCH, path: '/' }
    });
    console.log('Enabled GitHub Pages (branch ' + BRANCH + ', root).');
  } else if (!pages.source || pages.source.branch !== BRANCH || pages.source.path !== '/') {
    pages = await request('PUT', '/repos/' + owner + '/' + repoName + '/pages', {
      source: { branch: BRANCH, path: '/' }
    });
    console.log('Updated GitHub Pages source to ' + BRANCH + ' / root.');
  }

  const pagesUrl =
    (pages && pages.html_url) ||
    (repoName.toLowerCase() === owner.toLowerCase() + '.github.io'
      ? 'https://' + owner + '.github.io/'
      : 'https://' + owner + '.github.io/' + repoName + '/');

  let live = false;
  if (!args['no-wait']) {
    console.log('Waiting for the Pages build to go live at ' + pagesUrl + ' …');
    for (let i = 0; i < 40; i++) {
      await sleep(i === 0 ? 2000 : 4000);
      if (await pageIsLive(pagesUrl, '航迹 SkyLog')) {
        live = true;
        break;
      }
    }
    console.log(live ? 'Pages is live.' : 'Pages build is still in progress; it usually finishes within a few minutes.');
  }

  const result = {
    repository: repo.html_url || 'https://github.com/' + owner + '/' + repoName,
    pages: pagesUrl,
    branch: BRANCH,
    commit: commit.sha.slice(0, 7),
    files: files.length,
    live: live
  };
  writeFileSync(
    STATE_FILE,
    JSON.stringify(
      {
        owner: owner,
        repo: repoName,
        branch: BRANCH,
        url: pagesUrl,
        commit: commit.sha,
        updatedAt: new Date().toISOString()
      },
      null,
      2
    ) + '\n'
  );
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('PUBLISH FAILED: ' + (err && err.message ? err.message : err));
  if (err && err.status === 401) console.error('Check that the token is valid and not expired.');
  if (err && err.status === 403) console.error('Check token scopes (classic token needs "repo") and repository permissions.');
  if (err && err.data && err.data.errors) console.error(JSON.stringify(err.data.errors));
  process.exitCode = 1;
});
