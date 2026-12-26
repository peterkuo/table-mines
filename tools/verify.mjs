import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fixedHTML } from './history.mjs';
import { offlineHTML } from './offline.mjs';
import { isAllowedPreviewFile } from './preview.mjs';
import { validateDirectoryNames } from './directory-names.mjs';

const require = createRequire(import.meta.url);
const { messages, detectLanguage } = require('../locales.js');
const { GAME_UI, getGameUI } = require('../game-i18n.js');
const core = require('../app.js');

const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const stripAllowedLinks = html => html
  .replace(/<a id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer"[^>]*>[^<]*<\/a>/, '')
  .replace(/<a id="feedback" href="https:\/\/peterkuo\.github\.io\/webApps\/feedback\/[^"]*" target="_blank" rel="noopener noreferrer"[^>]*>[^<]*<\/a>/, '');

test('manual update instructions require a visible update control', () => {
  const page = read('index.html');
  assert.match(page, /id="update"[^>]*hidden[^>]*>[^<]*<\/button>\s*<p data-text="browserUpdates"/);
  assert.match(read('style.css'), /#update\[hidden\]\s*\{\s*display:\s*none/);
  assert.match(page, /id="offline"[\s\S]*?<\/a>\s*<p data-text="downloadHelp"/);
  assert.doesNotMatch(read('offline.html'), /data-text="(?:updates|browserUpdates|downloadHelp)"/);
});

test('18 languages shell complete and primary language fallback', () => {
  assert.equal(Object.keys(messages).length, 18);
  for (const [lang, t] of Object.entries(messages)) {
    assert.equal(detectLanguage([lang]), lang);
    for (const field of Object.keys(messages.en)) assert.ok(t[field]?.trim(), lang + ' ' + field);
    for (const [, field] of read('index.html').matchAll(/data-text="([^"]+)"/g)) assert.ok(t[field], field);
  }
  assert.equal(detectLanguage(['pl-PL', 'pt-BR']), 'en');
  assert.equal(detectLanguage(['zh-Hant-CN']), 'zh-TW');
  assert.equal(detectLanguage(['zh-Hans-HK']), 'zh-CN');
  assert.equal(detectLanguage([], 'fr-CA'), 'fr');
});

test('one portable file with same version, R042 credit, feedback link and full license', () => {
  const html = read('offline.html');
  const ver = read('version.js').trim().match(/^const RELEASE = '(v\d+)';$/)[1];
  assert.equal(html, offlineHTML(), 'Rebuild with node tools/offline.mjs');
  assert.ok(html.includes(read('LICENSE').trimEnd()));
  assert.match(read('version.js').trim(), /^const RELEASE = 'v(?:\d{3}|[1-9]\d{3,})';$/);
  assert.ok(html.includes(read('version.js').trim()));
  assert.match(html, /<a id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer"/);
  assert.ok(html.includes(`<a id="feedback" href="https://peterkuo.github.io/webApps/feedback/?app=table-mines&amp;v=${ver}&amp;lang=en"`));
  assert.doesNotMatch(stripAllowedLinks(html), /(?<!\.)\b(?:href|src)\s*=|goatcounter|google-site-verification/i);
  assert.doesNotMatch(read('style.css'), /@import\b|url\(/i);
  assert.match(read('index.html'), /href="\.\/offline\.html" download="table-mines\.html"/);
});

test('R042 plain-text Beta header credit, no duplicate IDs, no hardcoded root paths', () => {
  const html = read('index.html');
  const ver = read('version.js').trim().match(/^const RELEASE = '(v\d+)';$/)[1];
  const header = html.match(/<header\b[\s\S]*?<\/header>/)[0];
  assert.ok(header.includes(`<small id="version">${ver}</small><span class="beta-tag"> · Beta</span><span class="author-by"> by TaiOne</span>`));
  assert.doesNotMatch(header, /<a\b/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size, 'Duplicate id found');
  assert.doesNotMatch(html, /(?:href|src)="\/(?!\/)/, 'No hardcoded root-relative paths');
});

test('keyboard shortcuts trigger the download link', () => {
  let keydown, calls = 0;
  runInNewContext(read('download.js'), {
    document: {
      addEventListener(type, fn) { if (type === 'keydown') keydown = fn; },
      getElementById(id) { assert.equal(id, 'offline'); return { click() { calls++; } }; }
    }
  });
  for (const [ctrlKey, metaKey] of [[false, true], [true, false], [false, false]]) {
    keydown({ ctrlKey, metaKey, key: 's', cancelable: true, preventDefault() {} });
  }
  assert.equal(calls, 2);
});

test('cache and home screen assets are local', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const f of files) assert.ok(f.startsWith('./') && existsSync(f), f);
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) assert.ok(files.has(url), url);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.ok(files.has(icon.src), icon.src);
});

test('Help distinguishes browser and installed updates from fixed offline files', () => {
  const page = read('index.html');
  const file = read('offline.html');
  assert.match(page, /id="update".*data-text="checkUpdate"/);
  assert.match(page, /id="update"[\s\S]*?data-text="browserUpdates"[\s\S]*?id="offline"[\s\S]*?data-text="downloadHelp"/);
  assert.match(file, /data-text="fixedVersion"/);
  assert.doesNotMatch(file, /data-text="updates"|serviceWorker|location\.reload|id="offline"|id="update"|\bfetch\(/);
  for (const t of Object.values(messages)) {
    for (const key of ['checking', 'latest', 'updated', 'updateFailed', 'checkUpdate']) assert.ok(t[key]?.trim());
    assert.ok(t.updates.includes(t.checkUpdate) && t.downloadHelp.includes('HTML'));
    assert.ok(t.updates && t.browserUpdates && t.updates !== t.browserUpdates && t.fixedVersion.includes('HTML'));
  }
  assert.equal(messages['zh-TW'].checkUpdate, '檢查更新並安裝');
  assert.match(page, /<dialog\b(?:(?!<\/dialog>)[\s\S])*id="update"/);
  assert.match(messages['zh-TW'].fixedVersion, /即使連網也不會自動更新/);
});

test('reserve extra space below the top inset and keep language selector wide', () => {
  assert.match(read('index.html'), /viewport-fit=cover/);
  const css = read('style.css');
  assert.match(css, /calc\(env\(safe-area-inset-top,\s*0px\) \+ var\(--top-gap\)\)/);
  assert.match(css, /--top-gap:\s*[1-9]\d*px/);
  assert.match(css, /#language\s*\{[\s\S]*?min-width:\s*max\(7\.4rem,\s*112px\)[\s\S]*?white-space:\s*nowrap/);
});

test('localized public directory names (18 locales)', () => {
  const names = JSON.parse(read('tools/directory-names.json'));
  assert.deepEqual(Object.keys(names).sort(), Object.keys(messages).sort());
  validateDirectoryNames(names, 'table-mines');
});

test('one public GoatCounter visit, isolated from private URLs and offline use', () => {
  const entry = 'https://peterkuo.github.io/table-mines/';
  const code = read('site.js').split('// Count public page visits only.')[1].split('// End page count.')[0];
  function simulate(url, online = true, frame = false) {
    const hits = [], handlers = new Set();
    const document = {
      visibilityState: 'hidden', title: 'private',
      addEventListener: (_, fn) => handlers.add(fn),
      removeEventListener: (_, fn) => handlers.delete(fn)
    };
    const self = {};
    runInNewContext(code.slice(code.indexOf('\n')), {
      location: new URL(url), navigator: { onLine: online }, window: { self, top: frame ? {} : self },
      document, fetch: (u, options) => { hits.push([new URL(u), options]); return Promise.reject(Error('blocked')); }
    });
    assert.equal(hits.length, 0);
    document.visibilityState = 'visible';
    for (let i = 0; i < 2; i++) for (const fn of handlers) fn();
    return hits;
  }
  for (const suffix of ['?lang=ja&room=private#private', 'index.html']) {
    const hits = simulate(entry + suffix);
    assert.equal(hits.length, 1);
    const [[u, options]] = hits;
    assert.equal(u.origin + u.pathname, 'https://taione.goatcounter.com/count');
    assert.deepEqual([...u.searchParams.keys()], ['p', 't', 'rnd']);
    assert.equal(u.searchParams.get('p'), '/table-mines/');
    assert.equal(u.searchParams.get('t'), 'table-mines');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'origin');
  }
  for (const addr of ['file:///table-mines/index.html', 'http://localhost/table-mines/',
    'https://example.org/table-mines/', entry + 'other.html', entry + 'offline.html', entry + 'nested/']) {
    assert.equal(simulate(addr).length, 0);
  }
  assert.equal(simulate(entry, false).length, 0);
  assert.equal(simulate(entry, true, true).length, 0);
});

test('preview server allows every local asset referenced by index.html and sw.js', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) files.add(url);
  for (const f of files) {
    if (f === './') continue;
    const rel = f.replace(/^\.\//, '');
    assert.ok(isAllowedPreviewFile(rel), 'preview.mjs must allow ' + rel);
  }
});

test('archive index is valid and builder rejects unsafe copies', () => {
  const rows = JSON.parse(read('history/index.json'));
  const blocked = JSON.parse(read('tools/blocked-versions.json'));
  assert.ok(Array.isArray(rows) && Array.isArray(blocked));
  assert.deepEqual(readdirSync('history').sort(), ['index.json']);
  const html = read('offline.html'), license = read('LICENSE');
  const version = html.match(/const RELEASE = '(v\d+)';/)[1];
  assert.match(fixedHTML(html, version, license), /Content-Security-Policy/);
  assert.throws(() => fixedHTML(html + 'fetch(url)', version, license));
  assert.throws(() => fixedHTML(html, version, ''));
  assert.throws(() => fixedHTML(html + 'localStorage.clear()', version, license));
});

test('game-i18n.js provides complete en and zh-TW dictionaries', () => {
  assert.deepEqual(Object.keys(GAME_UI['zh-TW']).sort(), Object.keys(GAME_UI.en).sort());
  for (const [lang, table] of Object.entries(GAME_UI)) {
    for (const [k, v] of Object.entries(table)) {
      if (k === 'guide') assert.equal(v.length, 7, lang + ' guide length');
      else assert.ok(typeof v === 'string' && v.trim(), lang + ' ' + k);
    }
  }
  assert.equal(getGameUI('zh-TW').brand, '黑金掃雷');
  assert.equal(getGameUI('fr').brand, 'Table Mines');
});

test('pure game core invariants: deck composition, adjacency, shield relocation, blame resolution', () => {
  for (const size of [16, 20]) {
    for (const mines of [1, 2]) {
      for (const cards of [false, true]) {
        const comp = core.getCardComposition(size, mines, cards);
        assert.equal(comp.mines + comp.trap + comp.shield + comp.scanner + comp.safe, size);
        const deck = core.createDeck(size, mines, cards, () => 0.42);
        assert.equal(deck.length, size);
        assert.equal(deck.filter(t => t.kind === 'mine').length, mines);
      }
    }
  }
  // Adjacency corners vs center on 4x4
  assert.deepEqual(core.getAdjacentIndices(0, 16, 4).sort((a, b) => a - b), [1, 4, 5]);
  assert.equal(core.getAdjacentIndices(5, 16, 4).length, 8);
  assert.equal(core.getAdjacentIndices(19, 20, 4).length, 3);

  // Tension thresholds
  assert.equal(core.getTensionThreshold(1), 3);
  assert.equal(core.getTensionThreshold(2), 4);

  // Shield relocation hides mine in another hidden safe tile and keeps total mine count invariant
  const deck = core.createDeck(16, 1, true, () => 0.15);
  const mineIdx = deck.findIndex(t => t.kind === 'mine');
  const res = core.relocateMineForShield(deck, mineIdx, () => 0.5);
  assert.equal(res.relocated, true);
  assert.notEqual(res.newMineIndex, mineIdx);
  assert.equal(deck[mineIdx].blocked, true);
  assert.equal(deck[mineIdx].revealed, true);
  assert.equal(deck.filter(t => !t.revealed && t.kind === 'mine').length, 1);

  // Shield relocation prefers plain safe tiles so strategy cards are preserved
  const strategyDeck = [
    { index: 0, kind: 'mine', revealed: false, revealedBy: null, blocked: false },
    { index: 1, kind: 'scanner', revealed: false, revealedBy: null, blocked: false },
    { index: 2, kind: 'safe', revealed: false, revealedBy: null, blocked: false }
  ];
  const sRes = core.relocateMineForShield(strategyDeck, 0, () => 0);
  assert.equal(sRes.relocated, true);
  assert.equal(sRes.newMineIndex, 2);
  assert.equal(strategyDeck[1].kind, 'scanner');

  // When no hidden non-mine tile remains, shield safely defuses without deadlock
  // and getTotalNonMine does not double-subtract kind==='mine' && blocked===true
  const lastDeck = core.createDeck(16, 1, false, () => 0.1);
  const lastMine = lastDeck.findIndex(t => t.kind === 'mine');
  lastDeck.forEach((t, i) => { if (i !== lastMine) t.revealed = true; });
  const defused = core.relocateMineForShield(lastDeck, lastMine);
  assert.equal(defused.relocated, false);
  assert.equal(lastDeck.filter(t => !t.revealed && t.kind === 'mine').length, 0);
  assert.equal(core.getTotalNonMine(lastDeck), 15);

  // Blame resolution priority: fatalBlame > count > none
  assert.equal(core.resolveFatalBlame({ fatalBlame: null, blameEvents: [] }).type, 'none');
  assert.deepEqual(
    core.resolveFatalBlame({ fatalBlame: null, blameEvents: [{ by: 2 }, { by: 1 }, { by: 2 }] }),
    { type: 'count', by: 2, count: 2 }
  );
  assert.equal(
    core.resolveFatalBlame({ fatalBlame: { type: 'forced', by: 0, victim: 3 }, blameEvents: [{ by: 2 }] }).type,
    'forced'
  );
});

test('TASTE & defensive baseline: OG meta, CSS tokens, tap targets, reduced motion, error boundary, zero CDN', () => {
  const html = read('index.html');
  const css = read('style.css');
  const app = read('app.js');
  const ver = read('version.js').trim().match(/^const RELEASE = '(v\d+)';$/)[1];

  assert.ok(html.includes(`<small id="version">${ver}</small>`), 'index.html version must match version.js');
  for (const prop of ['og:type', 'og:title', 'og:description']) {
    assert.match(html, new RegExp(`<meta property="${prop}" content="[^"]+">`));
  }
  for (const token of ['--bg:', '--surface:', '--ink:', '--accent:', '--line:', '--radius:', '--tap-min: 44px']) {
    assert.ok(css.includes(token), `Missing CSS token ${token}`);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:focus-visible\s*\{/);
  assert.match(app, /SETUP_SCHEMA_VERSION\s*=\s*1/);
  assert.match(app, /TOAST_MS\s*=\s*1800/);
  assert.match(app, /addEventListener\('error'/);
  assert.match(app, /addEventListener\('unhandledrejection'/);
  assert.match(html, /id="errorBoundary"[^>]*hidden/);
  assert.match(app, /e\.key === '\?'/);
  assert.match(app, /e\.key === 'Escape'/);
  assert.doesNotMatch(stripAllowedLinks(html), /(?:href|src)="https?:\/\//i, 'No external CDN links in index.html');
  assert.doesNotMatch(app, /\bfetch\s*\(|XMLHttpRequest|WebSocket/);
  assert.ok(existsSync('tools/smoke.mjs'));
});
