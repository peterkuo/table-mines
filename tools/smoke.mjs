import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isAllowedPreviewFile } from './preview.mjs';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream'
};

function startServer() {
  return new Promise(resolveListen => {
    const server = createServer(async (req, res) => {
      const path = new URL(req.url, 'http://localhost').pathname;
      const file = path === '/' ? 'index.html' : path.slice(1);
      if (isAllowedPreviewFile(file)) {
        try {
          const data = await readFile(new URL('../' + file, import.meta.url));
          res.writeHead(200, { 'Content-Type': types[extname(file)] || 'text/plain; charset=utf-8' });
          res.end(data);
          return;
        } catch { /* fallthrough 404 */ }
      }
      res.writeHead(404).end();
    });
    server.listen(0, '127.0.0.1', () => resolveListen(server));
  });
}

async function checkRemoteUrl(baseUrl) {
  const expected = readFileSync(new URL('../version.js', import.meta.url), 'utf8').match(/RELEASE\s*=\s*'([^']+)'/)?.[1] || '';
  const target = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const [home, ver, offline] = await Promise.all([
    fetch(target),
    fetch(target + 'version.js'),
    fetch(target + 'offline.html')
  ]);
  const issues = [];
  if (!home.ok) issues.push(`index HTTP ${home.status}`);
  if (!ver.ok) issues.push(`version.js HTTP ${ver.status}`);
  if (!offline.ok) issues.push(`offline.html HTTP ${offline.status}`);
  const verText = ver.ok ? await ver.text() : '';
  if (expected && !verText.includes(expected)) issues.push(`version mismatch: expected ${expected}`);
  const homeText = home.ok ? await home.text() : '';
  if (!homeText.includes('Beta')) issues.push('missing Beta marker on live index');
  if (issues.length) {
    console.error('FAIL pages-smoke:', issues.join('; '));
    process.exit(1);
  }
  console.log(`PASS pages-smoke: ${target} (${expected || 'ok'}, Beta, index/version/offline 200)`);
}

function findBrowser() {
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
      ]
    : ['/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find(p => existsSync(p)) || null;
}

async function createCdpSession(exe) {
  const profile = mkdtempSync(join(tmpdir(), 'table-mines-cdp-'));
  const portFile = join(profile, 'DevToolsActivePort');
  const proc = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-extensions',
    '--disable-features=msEdgeStartupBoost',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });

  const wsUrl = await new Promise((resolveWs, rejectWs) => {
    let stderr = '';
    let settled = false;
    let pollTimer = null;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pollTimer) clearInterval(pollTimer);
      fn(val);
    };
    const timer = setTimeout(() => done(rejectWs, Error('CDP start timeout')), 15000);
    proc.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) done(resolveWs, m[1]);
    });
    proc.once('error', err => done(rejectWs, err));
    pollTimer = setInterval(() => {
      if (!existsSync(portFile)) return;
      try {
        const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        const p = Number(lines[0]);
        if (Number.isInteger(p) && p > 0 && lines[1]) {
          done(resolveWs, `ws://127.0.0.1:${p}${lines[1]}`);
        }
      } catch { /* wait flush */ }
    }, 100);
    proc.once('exit', code => {
      if (code === 0) return;
      done(rejectWs, Error('Browser exited early: ' + code));
    });
  });

  const targetRes = await fetch(wsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '/json/list'));
  const targets = await targetRes.json();
  const pageTarget = targets.find(t => t.type === 'page');
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(Error(msg.error.message || 'CDP error'));
      else res(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  });

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };
  const evalJs = async expr => {
    const out = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (out.exceptionDetails) throw Error(out.exceptionDetails.text || 'JS exception');
    return out.result.value;
  };
  const navigate = async u => {
    const loaded = new Promise(res => {
      const handler = () => res();
      on('Page.loadEventFired', handler);
    });
    await send('Page.navigate', { url: u });
    await Promise.race([loaded, new Promise(r => setTimeout(r, 4000))]);
    await new Promise(r => setTimeout(r, 120));
  };
  const close = async () => {
    try { ws.close(); } catch { /* ignore */ }
    try { proc.kill('SIGTERM'); } catch { /* ignore */ }
    await new Promise(r => setTimeout(r, 200));
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  return { send, on, evalJs, navigate, close };
}

async function runCdpSmoke() {
  const exe = findBrowser();
  if (!exe) {
    console.error('FAIL smoke: neither playwright nor Edge/Chrome found.');
    process.exit(1);
  }
  const server = await startServer();
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  const cdp = await createCdpSession(exe);
  const failures = [];
  const check = (cond, msg) => { if (!cond) failures.push(msg); };
  let stage = 'desktop';
  cdp.on('Runtime.exceptionThrown', p => failures.push(`[${stage}] pageerror: ${p.exceptionDetails?.text || 'error'}`));
  cdp.on('Runtime.consoleAPICalled', p => {
    if (p.type === 'error') failures.push(`[${stage}] console.error: ${(p.args || []).map(a => a.value ?? a.description).join(' ')}`);
  });
  cdp.on('Log.entryAdded', p => {
    if (p.entry?.level === 'error') failures.push(`[${stage}] log.error: ${p.entry.text}`);
  });

  try {
    // 1. Desktop 1280x800
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.navigate(url);
    const dSetup = await cdp.evalJs(`(() => {
      const s = document.getElementById('btnStartGame').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        startVisible: s.top >= 0 && s.bottom <= window.innerHeight + 2,
        rosterCollapsed: document.getElementById('setupRosterWrap').hidden,
        errorHidden: document.getElementById('errorBoundary').hidden,
        hasBeta: document.querySelector('header')?.textContent.includes('Beta')
      };
    })()`);
    check(!dSetup.overflow, '[desktop] horizontal overflow');
    check(dSetup.startVisible, '[desktop] btnStartGame outside fold');
    check(dSetup.rosterCollapsed, '[desktop] setupRosterWrap should start collapsed');
    check(dSetup.errorHidden, '[desktop] errorBoundary visible');
    check(dSetup.hasBeta, '[desktop] header missing Beta');

    // Help dialog open/close + language select & share button inside Help
    await cdp.evalJs(`document.getElementById('help').click(); document.getElementById('helpDialog').open`);
    check(await cdp.evalJs(`document.getElementById('helpDialog').open`), '[desktop] help dialog failed to open');
    const helpCheck = await cdp.evalJs(`(() => {
      const langSel = document.getElementById('language').getBoundingClientRect();
      const shareBtn = document.getElementById('btnShareApp').getBoundingClientRect();
      return { langWide: langSel.width >= 112, shareVisible: shareBtn.width > 40 && shareBtn.height >= 44 };
    })()`);
    check(helpCheck.langWide, '[desktop] #language narrower than 112px inside help dialog');
    check(helpCheck.shareVisible, '[desktop] #btnShareApp not visible inside help dialog');
    await cdp.evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); !document.getElementById('helpDialog').open`);
    check(await cdp.evalJs(`!document.getElementById('helpDialog').open`), '[desktop] Esc did not close help');

    // Persistence + schemaVersion
    await cdp.evalJs(`document.getElementById('btnBoard20').click(); document.getElementById('btnMine2').click(); document.getElementById('btnPPlus').click();`);
    await cdp.navigate(url);
    const persisted = await cdp.evalJs(`JSON.parse(localStorage.getItem('table-mines:setup') || '{}')`);
    check(persisted.boardSize === 20 && persisted.mineCount === 2 && persisted.playerCount === 5 && persisted.schemaVersion === 1, '[desktop] setup persistence failed');

    // Full gameplay loop handling all strategy modals & scanner picks
    await cdp.evalJs(`document.getElementById('btnStartGame').click();`);
    check((await cdp.evalJs(`document.querySelectorAll('#boardGrid .tile').length`)) === 20, '[desktop] expected 20 tiles');
    check(await cdp.evalJs(`document.documentElement.scrollWidth <= window.innerWidth + 1`), '[desktop] play overflow');
    const reachedResult = await cdp.evalJs(`(async () => {
      for (let i = 0; i < 60; i++) {
        if (!document.getElementById('screen-result').hidden) return true;
        if (!document.getElementById('blameModal').hidden) {
          document.querySelector('#blameTargets .target-btn')?.click();
        } else if (!document.getElementById('shieldGotModal').hidden) {
          document.getElementById('btnShieldGotOk').click();
        } else if (!document.getElementById('scanModal').hidden) {
          document.getElementById('btnScanClose').click();
        } else if (!document.getElementById('mineShieldModal').hidden) {
          document.getElementById('btnUseShield').click();
        } else {
          const scanTarget = document.querySelector('#boardGrid .tile.is-scan-target');
          const tile = scanTarget || document.querySelector('#boardGrid .tile:not(:disabled)');
          if (tile) tile.click();
        }
        await new Promise(r => setTimeout(r, 180));
      }
      await new Promise(r => setTimeout(r, 1100));
      return !document.getElementById('screen-result').hidden;
    })()`);
    check(reachedResult, '[desktop] gameplay loop did not reach result screen');
    check(await cdp.evalJs(`document.documentElement.scrollWidth <= window.innerWidth + 1`), '[desktop] result overflow');

    // Locale stress checks (zh-TW, de, ar RTL, en)
    await cdp.evalJs(`document.getElementById('btnBackSetup').click();`);
    for (const lang of ['zh-TW', 'de', 'ar', 'en']) {
      const ok = await cdp.evalJs(`(() => {
        const sel = document.getElementById('language');
        sel.value = '${lang}';
        sel.dispatchEvent(new Event('change'));
        return {
          lang: document.documentElement.lang === '${lang}',
          dir: document.documentElement.dir === '${lang === 'ar' ? 'rtl' : 'ltr'}',
          noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
          fbHasLang: document.getElementById('feedback').href.includes('lang=${lang}')
        };
      })()`);
      check(ok.lang && ok.dir && ok.noOverflow && ok.fbHasLang, `[desktop] locale check failed for ${lang}`);
    }

    // Corrupt localStorage recovery
    await cdp.evalJs(`localStorage.setItem('table-mines:setup', '{broken-json');`);
    await cdp.navigate(url);
    check(await cdp.evalJs(`document.getElementById('errorBoundary').hidden && document.getElementById('valPlayers').textContent === '4'`), '[desktop] corrupt localStorage recovery failed');

    // 2. Mobile 390x844
    stage = 'mobile';
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.navigate(url);
    const mSetup = await cdp.evalJs(`(() => {
      const sel = document.getElementById('language');
      sel.value = 'zh-TW';
      sel.dispatchEvent(new Event('change'));
      const start = document.getElementById('btnStartGame').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        startVisible: start.top >= 0 && start.bottom <= window.innerHeight + 2,
        brand: document.getElementById('brandName').textContent
      };
    })()`);
    check(!mSetup.overflow, '[mobile] setup overflow');
    check(mSetup.startVisible, '[mobile] btnStartGame outside fold');
    check(mSetup.brand === '黑金掃雷', '[mobile] zh-TW brand mismatch');

    await cdp.evalJs(`document.getElementById('btnStartGame').click();`);
    const mPlay = await cdp.evalJs(`(() => {
      const tile = document.querySelector('#boardGrid .tile')?.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        tileMinSize: tile ? Math.min(tile.width, tile.height) >= 44 : false
      };
    })()`);
    check(!mPlay.overflow, '[mobile] play overflow');
    check(mPlay.tileMinSize, '[mobile] tiles smaller than 44px');

    // 3. Offline single-file HTML via file://
    stage = 'offline';
    await cdp.navigate(pathToFileURL(resolve('offline.html')).href);
    await cdp.evalJs(`document.getElementById('btnStartGame').click();`);
    check((await cdp.evalJs(`document.querySelectorAll('#boardGrid .tile').length`)) === 16, '[offline] offline.html failed to start game');
  } finally {
    await cdp.close();
    server.close();
  }

  if (failures.length) {
    console.error('FAIL smoke:\n' + failures.map(f => ' - ' + f).join('\n'));
    process.exit(1);
  }
  console.log('PASS smoke (CDP): desktop 1280x800, mobile 390x844, full play loop & modals, locales (zh-TW/de/ar/en), corrupt storage & file:// offline.html (0 errors)');
}

async function runPlaywrightSmoke(playwright) {
  const server = await startServer();
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  const browser = await playwright.chromium.launch();
  const failures = [];
  const check = (cond, msg) => { if (!cond) failures.push(msg); };

  try {
    const dPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    dPage.on('console', msg => { if (msg.type() === 'error') failures.push(`[desktop] console.error: ${msg.text()}`); });
    dPage.on('pageerror', err => failures.push(`[desktop] pageerror: ${err.message}`));
    dPage.on('response', res => { if (res.status() >= 400) failures.push(`[desktop] HTTP ${res.status()}: ${res.url()}`); });
    await dPage.goto(url, { waitUntil: 'networkidle' });
    check(await dPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '[desktop] overflow');
    await dPage.click('#btnStartGame');
    check((await dPage.locator('#boardGrid .tile').count()) === 16, '[desktop] expected 16 tiles');
    await dPage.close();

    const mPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    mPage.on('console', msg => { if (msg.type() === 'error') failures.push(`[mobile] console.error: ${msg.text()}`); });
    mPage.on('pageerror', err => failures.push(`[mobile] pageerror: ${err.message}`));
    await mPage.goto(url, { waitUntil: 'networkidle' });
    check(await mPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '[mobile] overflow');
    await mPage.close();
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.error('FAIL smoke:\n' + failures.map(f => ' - ' + f).join('\n'));
    process.exit(1);
  }
  console.log('PASS smoke (Playwright): desktop 1280x800 & mobile 390x844 (0 errors)');
}

const urlFlag = process.argv.indexOf('--url');
if (urlFlag >= 0 && process.argv[urlFlag + 1]) {
  checkRemoteUrl(process.argv[urlFlag + 1]);
} else {
  let playwright = null;
  try { playwright = await import('playwright'); } catch { /* fallback to CDP */ }
  if (playwright) await runPlaywrightSmoke(playwright);
  else await runCdpSmoke();
}
