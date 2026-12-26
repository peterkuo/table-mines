'use strict';

// ======================== PURE GAME CORE (Testable) ========================
const SETUP_SCHEMA_VERSION = 1;
const STORAGE_KEY = 'table-mines:setup';
const LANG_KEY = 'table-mines:lang';
const TOAST_MS = 1800;
const MAX_SHIELDS = 2;

function getCardComposition(boardSize, mineCount, cardsEnabled) {
  const mines = mineCount === 2 ? 2 : 1;
  const total = boardSize === 20 ? 20 : 16;
  if (!cardsEnabled) {
    return { total, mines, trap: 0, shield: 0, scanner: 0, safe: total - mines };
  }
  if (total === 20) {
    const trap = 2;
    const shield = mines === 2 ? 2 : 1;
    const scanner = 1;
    return { total, mines, trap, shield, scanner, safe: total - mines - trap - shield - scanner };
  }
  const trap = 1;
  const shield = 1;
  const scanner = 1;
  return { total, mines, trap, shield, scanner, safe: total - mines - trap - shield - scanner };
}

function shuffleArray(items, rng = Math.random) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function createDeck(boardSize, mineCount, cardsEnabled, rng = Math.random) {
  const comp = getCardComposition(boardSize, mineCount, cardsEnabled);
  const kinds = [];
  for (let i = 0; i < comp.mines; i++) kinds.push('mine');
  for (let i = 0; i < comp.trap; i++) kinds.push('trap');
  for (let i = 0; i < comp.shield; i++) kinds.push('shield');
  for (let i = 0; i < comp.scanner; i++) kinds.push('scanner');
  for (let i = 0; i < comp.safe; i++) kinds.push('safe');
  return shuffleArray(kinds, rng).map((kind, idx) => ({
    index: idx,
    kind,
    revealed: false,
    revealedBy: null,
    blocked: false
  }));
}

function getAdjacentIndices(index, total, cols = 4) {
  const rows = Math.ceil(total / cols);
  const r = Math.floor(index / cols);
  const c = index % cols;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        const ni = nr * cols + nc;
        if (ni < total) out.push(ni);
      }
    }
  }
  return out;
}

function getHiddenCount(tiles) {
  let count = 0;
  for (const t of tiles) if (!t.revealed) count++;
  return count;
}

function getTensionThreshold(mineCount) {
  return mineCount === 2 ? 4 : 3;
}

function getTotalNonMine(tiles) {
  let excluded = 0;
  for (const t of tiles) {
    if (t.kind === 'mine' || t.blocked) excluded++;
  }
  return tiles.length - excluded;
}

function relocateMineForShield(tiles, mineIndex, rng = Math.random) {
  const hiddenOthers = [];
  for (let i = 0; i < tiles.length; i++) {
    if (i !== mineIndex && !tiles[i].revealed) hiddenOthers.push(i);
  }
  tiles[mineIndex].revealed = true;
  tiles[mineIndex].blocked = true;
  if (!hiddenOthers.length) {
    return { relocated: false, newMineIndex: null };
  }
  const safeTargets = hiddenOthers.filter(i => tiles[i].kind !== 'mine');
  if (!safeTargets.length) {
    return { relocated: false, newMineIndex: null };
  }
  // Prefer plain safe tiles so unrevealed strategy cards are not silently overwritten.
  const pureSafe = safeTargets.filter(i => tiles[i].kind === 'safe');
  const pool = pureSafe.length ? pureSafe : safeTargets;
  const targetIdx = pool[Math.floor(rng() * pool.length)];
  const swappedKind = tiles[targetIdx].kind;
  tiles[targetIdx].kind = 'mine';
  tiles[mineIndex].kind = swappedKind;
  return { relocated: true, newMineIndex: targetIdx };
}

function resolveFatalBlame(game) {
  if (game.fatalBlame) return game.fatalBlame;
  if (game.blameEvents.length) {
    const counts = new Map();
    for (const ev of game.blameEvents) {
      counts.set(ev.by, (counts.get(ev.by) || 0) + 1);
    }
    let bestPlayer = game.blameEvents[0].by;
    let bestCount = 0;
    for (const [p, c] of counts.entries()) {
      if (c > bestCount) { bestPlayer = p; bestCount = c; }
    }
    return { type: 'count', by: bestPlayer, count: bestCount };
  }
  return { type: 'none' };
}

if (typeof module !== 'undefined') {
  module.exports = {
    SETUP_SCHEMA_VERSION,
    getCardComposition,
    createDeck,
    getAdjacentIndices,
    getHiddenCount,
    getTensionThreshold,
    getTotalNonMine,
    relocateMineForShield,
    resolveFatalBlame
  };
}

// ======================== BROWSER APPLICATION ========================
if (typeof document !== 'undefined') {
  var currentScreen = 'setup';

  const ICONS = {
    safe: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    mine: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="5" y1="5" x2="7.2" y2="7.2"/><line x1="16.8" y1="16.8" x2="19" y2="19"/><line x1="19" y1="5" x2="16.8" y2="7.2"/><line x1="7.2" y1="16.8" x2="5" y2="19"/></svg>',
    trap: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    shield: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
    shieldTiny: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    scanner: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>',
    blocked: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/></svg>'
  };

  // ======================== STORAGE HELPERS ========================
  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch { /* ignore quota / private mode */ }
  }
  function safeRemove(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }

  function defaultSetup() {
    return {
      schemaVersion: SETUP_SCHEMA_VERSION,
      boardSize: 16,
      mineCount: 1,
      playerCount: 4,
      cardsEnabled: true,
      soundEnabled: true,
      names: Array.from({ length: 8 }, (_, i) => '')
    };
  }

  function loadSetup() {
    const raw = safeGet(STORAGE_KEY);
    if (!raw) return defaultSetup();
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultSetup();
      const base = defaultSetup();
      base.boardSize = parsed.boardSize === 20 ? 20 : 16;
      base.mineCount = parsed.mineCount === 2 ? 2 : 1;
      const pc = Number(parsed.playerCount);
      base.playerCount = Number.isInteger(pc) && pc >= 2 && pc <= 8 ? pc : 4;
      base.cardsEnabled = parsed.cardsEnabled !== false;
      base.soundEnabled = parsed.soundEnabled !== false;
      if (Array.isArray(parsed.names)) {
        for (let i = 0; i < 8; i++) {
          const n = parsed.names[i];
          base.names[i] = typeof n === 'string' ? n.trim().slice(0, 10) : '';
        }
      }
      return base;
    } catch {
      return defaultSetup();
    }
  }

  function saveSetup() {
    setup.schemaVersion = SETUP_SCHEMA_VERSION;
    safeSet(STORAGE_KEY, JSON.stringify(setup));
  }

  // ======================== SOUND ENGINE (WebAudio, zero keep-alive) ========================
  let audioCtx = null;
  let heartbeatTimer = null;

  function ensureAudio() {
    if (!setup.soundEnabled) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(ctx, { freq, endFreq, type = 'sine', duration = 0.12, gain = 0.12, delay = 0 }) {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playNoise(ctx, { duration = 0.25, gain = 0.22, filterFreq = 800, delay = 0 }) {
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + delay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);
    noiseSource.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    noiseSource.start(ctx.currentTime + delay);
  }

  function sfx(name) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      if (name === 'tap') {
        playTone(ctx, { freq: 185, endFreq: 95, type: 'triangle', duration: 0.055, gain: 0.1 });
      } else if (name === 'safe') {
        playTone(ctx, { freq: 523.25, type: 'triangle', duration: 0.14, gain: 0.09 });
        playTone(ctx, { freq: 783.99, type: 'sine', duration: 0.18, gain: 0.06, delay: 0.04 });
      } else if (name === 'trap') {
        playTone(ctx, { freq: 420, endFreq: 210, type: 'sawtooth', duration: 0.2, gain: 0.08 });
        playTone(ctx, { freq: 310, endFreq: 155, type: 'triangle', duration: 0.22, gain: 0.1, delay: 0.12 });
      } else if (name === 'shield') {
        playTone(ctx, { freq: 330, type: 'triangle', duration: 0.26, gain: 0.1 });
        playTone(ctx, { freq: 495, type: 'sine', duration: 0.34, gain: 0.08, delay: 0.05 });
      } else if (name === 'scan') {
        playTone(ctx, { freq: 680, endFreq: 1020, type: 'sine', duration: 0.12, gain: 0.07 });
        playTone(ctx, { freq: 920, endFreq: 1180, type: 'sine', duration: 0.11, gain: 0.05, delay: 0.13 });
      } else if (name === 'heartbeat') {
        playTone(ctx, { freq: 64, endFreq: 42, type: 'sine', duration: 0.14, gain: 0.22 });
        playTone(ctx, { freq: 54, endFreq: 36, type: 'sine', duration: 0.16, gain: 0.16, delay: 0.18 });
      } else if (name === 'boom') {
        playNoise(ctx, { duration: 0.48, gain: 0.26, filterFreq: 950 });
        playTone(ctx, { freq: 110, endFreq: 32, type: 'sawtooth', duration: 0.55, gain: 0.24 });
        // Siren sweep
        playTone(ctx, { freq: 660, endFreq: 1120, type: 'sawtooth', duration: 0.28, gain: 0.08, delay: 0.08 });
        playTone(ctx, { freq: 1120, endFreq: 600, type: 'sawtooth', duration: 0.32, gain: 0.08, delay: 0.36 });
        playTone(ctx, { freq: 600, endFreq: 1080, type: 'sawtooth', duration: 0.3, gain: 0.07, delay: 0.68 });
      } else if (name === 'win') {
        playTone(ctx, { freq: 523.25, type: 'triangle', duration: 0.18, gain: 0.09 });
        playTone(ctx, { freq: 659.25, type: 'triangle', duration: 0.18, gain: 0.09, delay: 0.1 });
        playTone(ctx, { freq: 783.99, type: 'triangle', duration: 0.32, gain: 0.1, delay: 0.2 });
      }
    } catch { /* audio errors never break gameplay */ }
  }

  function stopHeartbeat() {
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function syncHeartbeat() {
    const shouldBeat =
      currentScreen === 'play' &&
      game &&
      !game.ended &&
      setup.soundEnabled &&
      document.visibilityState === 'visible' &&
      getHiddenCount(game.tiles) <= getTensionThreshold(game.mineCount) &&
      getHiddenCount(game.tiles) > 0;
    if (shouldBeat && heartbeatTimer === null) {
      sfx('heartbeat');
      heartbeatTimer = setInterval(() => {
        if (document.visibilityState !== 'visible' || currentScreen !== 'play' || !game || game.ended || !setup.soundEnabled) {
          stopHeartbeat();
          return;
        }
        sfx('heartbeat');
      }, 1050);
    } else if (!shouldBeat && heartbeatTimer !== null) {
      stopHeartbeat();
    }
  }

  function vibrate(pattern) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' &&
          (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
        navigator.vibrate(pattern);
      }
    } catch { /* ignore */ }
  }

  function triggerBlastFlash() {
    const overlay = document.getElementById('flashOverlay');
    if (!overlay) return;
    overlay.classList.remove('is-flashing');
    void overlay.offsetWidth;
    overlay.classList.add('is-flashing');
  }

  // ======================== LANGUAGE & SHELL ========================
  const langSelect = document.getElementById('language');
  let manualLang = safeGet(LANG_KEY);
  let activeLang = 'en';

  function resolveLanguage() {
    const q = new URLSearchParams(location.search).get('lang');
    if (q && Object.hasOwn(messages, q)) return q;
    if (manualLang && Object.hasOwn(messages, manualLang)) return manualLang;
    return detectLanguage(navigator.languages, navigator.language);
  }

  function ui() {
    return getGameUI(activeLang);
  }

  function shell() {
    return messages[activeLang] || messages.en;
  }

  function fmt(str, vars = {}) {
    return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
  }

  function playerName(idx) {
    const custom = setup.names[idx]?.trim();
    return custom || fmt(ui().playerDefault, { n: idx + 1 });
  }

  function populateLanguageSelect() {
    langSelect.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = shell().auto;
    langSelect.append(autoOpt);
    for (const [code, table] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = table.name;
      langSelect.append(opt);
    }
    langSelect.value = manualLang && Object.hasOwn(messages, manualLang) ? manualLang : 'auto';
  }

  function applyLanguage() {
    activeLang = resolveLanguage();
    const t = shell();
    const g = ui();
    document.documentElement.lang = activeLang;
    document.documentElement.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    document.title = g.brand;

    // Update shell data-text nodes
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key]) node.textContent = t[key];
    }
    langSelect.options[0].textContent = t.auto;
    langSelect.setAttribute('aria-label', t.language);
    document.getElementById('help').setAttribute('aria-label', t.help);
    document.getElementById('close').setAttribute('aria-label', t.close);
    document.getElementById('moreApps')?.setAttribute('aria-label', t.moreAppsLabel || t.moreApps);
    const fb = document.getElementById('feedback');
    if (fb) {
      fb.href = 'https://peterkuo.github.io/webApps/feedback/?app=table-mines&v=' + encodeURIComponent(RELEASE) + '&lang=' + encodeURIComponent(activeLang);
      fb.setAttribute('aria-label', t.feedbackLabel || t.feedback);
    }
    const verEl = document.getElementById('version');
    if (verEl) verEl.textContent = RELEASE;

    // Game labels
    document.getElementById('brandName').textContent = g.brand;
    document.getElementById('setupBadge').textContent = g.badge;
    document.getElementById('setupHeading').textContent = g.subtitle;
    document.getElementById('lblBoard').textContent = g.cfgBoard;
    document.getElementById('subBoard16').textContent = g.board16Sub;
    document.getElementById('subBoard20').textContent = g.board20Sub;
    document.getElementById('lblMines').textContent = g.cfgMines;
    document.getElementById('mainMine1').textContent = g.mine1;
    document.getElementById('subMine1').textContent = g.mine1Sub;
    document.getElementById('mainMine2').textContent = g.mine2;
    document.getElementById('subMine2').textContent = g.mine2Sub;
    document.getElementById('lblPlayers').textContent = g.cfgPlayers;
    document.getElementById('notePlayers').textContent = g.playersHint;
    document.getElementById('txtEditNames').textContent = g.editNamesBtn;
    document.getElementById('lblCards').textContent = g.cfgCards;
    document.getElementById('noteCards').textContent = g.cfgCardsSub;
    document.getElementById('lblRenameHint').textContent = g.renameHint;
    document.getElementById('txtStartBtn').textContent = g.startBtn;
    document.getElementById('txtShareApp').textContent = g.shareBtn;
    const quickLangBtn = document.getElementById('btnQuickLang');
    if (quickLangBtn) {
      quickLangBtn.textContent = activeLang === 'zh-TW' ? 'EN' : '繁中';
      quickLangBtn.setAttribute('aria-label', t.language);
      quickLangBtn.title = t.language;
    }
    document.getElementById('btnRestartTop').setAttribute('aria-label', g.restartBtn);
    document.getElementById('btnRestartTop').title = g.restartBtn;
    document.getElementById('txtTurnLabel').textContent = g.turnLabel;
    document.getElementById('lblStatSafe').textContent = g.safeStat;
    document.getElementById('lblStatMines').textContent = g.mineStat;
    document.getElementById('lblStatLeft').textContent = g.leftStat;
    document.getElementById('lblResSurvived').textContent = g.statSurvived;
    document.getElementById('lblResShields').textContent = g.statShieldUsed;
    document.getElementById('lblResScans').textContent = g.statScansUsed;
    document.getElementById('lblResBlame').textContent = g.statBlameTitle;
    document.getElementById('lblRosterTitle').textContent = g.rosterTitle;
    document.getElementById('txtPlayAgain').textContent = g.playAgain;
    document.getElementById('txtShareResult').textContent = g.shareResult;
    document.getElementById('txtBackSetup').textContent = g.backSetup;
    document.getElementById('blameHeading').textContent = g.blameTitle;
    document.getElementById('blameSub').textContent = g.blameSub;
    document.getElementById('shieldGotHeading').textContent = g.shieldGotTitle;
    document.getElementById('btnShieldGotOk').textContent = g.shieldGotBtn;
    document.getElementById('btnScanHold').textContent = g.scanHoldBtn;
    document.getElementById('btnScanClose').textContent = g.scanHideBtn;
    document.getElementById('mineShieldHeading').textContent = g.mineShieldTitle;
    document.getElementById('btnUseShield').textContent = g.mineShieldUse;
    document.getElementById('btnAcceptBoom').textContent = g.mineShieldAccept;
    document.getElementById('renameHeading').textContent = g.renameTitle;
    document.getElementById('btnRenameCancel').textContent = g.cancel;
    document.getElementById('btnRenameSave').textContent = g.save;
    document.getElementById('restartHeading').textContent = g.restartTitle;
    document.getElementById('restartSub').textContent = g.restartSub;
    document.getElementById('btnRestartCancel').textContent = g.cancel;
    document.getElementById('btnRestartConfirm').textContent = g.restartConfirm;
    document.getElementById('errorBoundaryMsg').textContent = g.errorFallback;
    document.getElementById('btnErrorReload').textContent = g.reload;
    document.getElementById('btnErrorReset').textContent = g.resetPrefs;

    // Guide (R034 segmented + bold)
    const guideBox = document.getElementById('guideContent');
    guideBox.replaceChildren();
    for (const html of g.guide) {
      const p = document.createElement('p');
      p.innerHTML = html;
      guideBox.append(p);
    }
    document.getElementById('shortcutsHint').textContent = g.shortcutsHint;

    renderSoundButton();
    renderSetup();
    if (game && currentScreen === 'play') renderPlay();
    if (game && currentScreen === 'result') renderResult();
  }

  // ======================== TOAST (R098 Top Layer) ========================
  let toastTimer = null;
  function showToast(text) {
    const el = document.getElementById('toast');
    el.textContent = text;
    try {
      if (typeof el.showPopover === 'function' && !el.matches(':popover-open')) el.showPopover();
    } catch { /* fallback to class */ }
    el.classList.add('is-open');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('is-open');
      try {
        if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) el.hidePopover();
      } catch { /* ignore */ }
      toastTimer = null;
    }, TOAST_MS);
  }

  async function shareOrCopy(text, copiedMsg) {
    const shareUrl = location.protocol === 'file:' ? 'https://peterkuo.github.io/table-mines/' : location.href.split('#')[0];
    try {
      if (navigator.share) {
        await navigator.share({ title: ui().brand, text, url: shareUrl });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    const payload = `${text} ${shareUrl}`.trim();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        showToast(copiedMsg);
        return;
      }
    } catch { /* fallback below */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = payload;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      showToast(ok ? copiedMsg : ui().copyFailed);
    } catch {
      showToast(ui().copyFailed);
    }
  }

  // ======================== STATE ========================
  let setup = loadSetup();
  let game = null;
  let editingPlayerIdx = null;
  let inputLocked = false;
  let detonateTimer = null;
  let lastFocusedEl = null;

  function clearDetonateTimer() {
    if (detonateTimer !== null) {
      clearTimeout(detonateTimer);
      detonateTimer = null;
    }
  }

  function openModal(modalId, focusSelector) {
    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.hidden = false;
    setTimeout(() => {
      const target = focusSelector ? modal.querySelector(focusSelector) : modal.querySelector('button, input');
      if (target && typeof target.focus === 'function') target.focus();
    }, 20);
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.hidden = true;
    if (lastFocusedEl && lastFocusedEl.isConnected && typeof lastFocusedEl.focus === 'function') {
      try { lastFocusedEl.focus(); } catch { /* ignore */ }
    }
    lastFocusedEl = null;
  }

  function showScreen(name) {
    currentScreen = name;
    for (const id of ['setup', 'play', 'result']) {
      const sec = document.getElementById('screen-' + id);
      sec.hidden = id !== name;
      sec.classList.toggle('active', id === name);
    }
    document.getElementById('btnRestartTop').hidden = name !== 'play';
    syncHeartbeat();
  }

  function renderSoundButton() {
    const btn = document.getElementById('btnSound');
    const on = setup.soundEnabled;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? ui().soundOn : ui().soundOff);
    btn.title = on ? ui().soundOn : ui().soundOff;
    document.getElementById('iconSoundOn').hidden = !on;
    document.getElementById('iconSoundOff').hidden = on;
  }

  function renderSetup() {
    const b16 = document.getElementById('btnBoard16');
    const b20 = document.getElementById('btnBoard20');
    b16.classList.toggle('active', setup.boardSize === 16);
    b16.setAttribute('aria-pressed', String(setup.boardSize === 16));
    b20.classList.toggle('active', setup.boardSize === 20);
    b20.setAttribute('aria-pressed', String(setup.boardSize === 20));

    const m1 = document.getElementById('btnMine1');
    const m2 = document.getElementById('btnMine2');
    m1.classList.toggle('active', setup.mineCount === 1);
    m1.setAttribute('aria-pressed', String(setup.mineCount === 1));
    m2.classList.toggle('active', setup.mineCount === 2);
    m2.setAttribute('aria-pressed', String(setup.mineCount === 2));

    document.getElementById('valPlayers').textContent = String(setup.playerCount);
    document.getElementById('btnPMinus').disabled = setup.playerCount <= 2;
    document.getElementById('btnPPlus').disabled = setup.playerCount >= 8;

    document.getElementById('btnToggleCards').setAttribute('aria-checked', String(setup.cardsEnabled));

    const chips = document.getElementById('setupPlayerChips');
    chips.replaceChildren();
    for (let i = 0; i < setup.playerCount; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'player-chip';
      btn.textContent = playerName(i);
      btn.addEventListener('click', () => openRenameModal(i));
      chips.append(btn);
    }
  }

  function openRenameModal(idx) {
    editingPlayerIdx = idx;
    const input = document.getElementById('renameInput');
    input.value = playerName(idx);
    openModal('renameModal', '#renameInput');
    setTimeout(() => { input.select(); }, 25);
  }

  function closeRenameModal() {
    editingPlayerIdx = null;
    closeModal('renameModal');
  }

  // ======================== GAME FLOW ========================
  function startNewGame() {
    clearDetonateTimer();
    stopHeartbeat();
    closeAllModals();
    ensureAudio();
    const tiles = createDeck(setup.boardSize, setup.mineCount, setup.cardsEnabled);
    const players = Array.from({ length: setup.playerCount }, (_, i) => ({
      index: i,
      shields: 0,
      pendingBlame: 0,
      lastBlameBy: null,
      lastBlameSource: null,
      safeFlipped: 0,
      minesBlocked: 0,
      detonated: false
    }));
    game = {
      boardSize: setup.boardSize,
      mineCount: setup.mineCount,
      cardsEnabled: setup.cardsEnabled,
      tiles,
      players,
      currentPlayer: 0,
      flipsRemaining: 1,
      activeBlameBy: null,
      activeBlameSource: null,
      phase: 'play', // play | blame | shieldGot | scanPick | scanReveal | shieldDecision
      scanTargets: [],
      scanPeekMine: false,
      pendingMineIdx: null,
      pendingShieldGain: false,
      clearedSafe: 0,
      shieldsUsed: 0,
      scansUsed: 0,
      blameEvents: [],
      fatalBlame: null,
      detonatedTile: null,
      detonatedBy: null,
      outcome: null, // boom | safe
      ended: false
    };
    inputLocked = false;
    sfx('tap');
    showScreen('play');
    renderPlay();
  }

  function closeAllModals() {
    for (const id of ['blameModal', 'shieldGotModal', 'scanModal', 'mineShieldModal', 'renameModal', 'restartModal']) {
      document.getElementById(id).hidden = true;
    }
  }

  function renderPlay() {
    if (!game) return;
    const g = ui();
    const hidden = getHiddenCount(game.tiles);
    const isTension = !game.ended && hidden <= getTensionThreshold(game.mineCount) && hidden > 0;
    const activeMines = game.tiles.filter(t => !t.revealed && t.kind === 'mine').length;
    const totalNonMine = getTotalNonMine(game.tiles);

    const p = game.players[game.currentPlayer];
    document.getElementById('hudPlayer').textContent = playerName(p.index);

    const turnTag = document.getElementById('hudTurnTag');
    if (game.flipsRemaining > 1 || game.activeBlameSource === 'shield') {
      turnTag.hidden = false;
      turnTag.textContent = game.flipsRemaining > 1
        ? fmt(g.forcedLabel, { n: game.flipsRemaining })
        : g.chainLabel;
    } else {
      turnTag.hidden = true;
    }

    document.getElementById('valSafe').textContent = `${game.clearedSafe}/${totalNonMine}`;
    document.getElementById('valMines').textContent = String(activeMines);
    document.getElementById('valLeft').textContent = String(hidden);

    document.getElementById('hudBar').classList.toggle('is-tension', isTension);
    document.getElementById('boardFrame').classList.toggle('is-tension', isTension);

    const strip = document.getElementById('statusStrip');
    const statusText = document.getElementById('statusText');
    strip.classList.remove('is-tension', 'is-scan');
    if (game.phase === 'scanPick') {
      strip.classList.add('is-scan');
      statusText.textContent = game.scanFallback ? g.scanFallbackHint : g.scanModeHint;
    } else if (isTension) {
      strip.classList.add('is-tension');
      statusText.textContent = g.tensionHint;
    } else {
      statusText.textContent = '';
    }

    const grid = document.getElementById('boardGrid');
    grid.replaceChildren();
    const scanSet = new Set(game.phase === 'scanPick' ? game.scanTargets : []);
    for (const tile of game.tiles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.dataset.index = String(tile.index);

      if (tile.revealed) {
        btn.classList.add('is-revealed');
        btn.disabled = true;
        if (tile.blocked) {
          btn.classList.add('state-blocked');
          btn.innerHTML = `<span class="tile-icon">${ICONS.blocked}</span><span class="tile-tag">${escapeHtml(g.legendBlocked)}</span>`;
          btn.setAttribute('aria-label', `${tile.index + 1} ${g.legendBlocked}`);
        } else if (tile.kind === 'mine') {
          btn.classList.add('state-mine');
          if (game.detonatedTile === tile.index) btn.classList.add('is-detonated');
          btn.innerHTML = `<span class="tile-icon">${ICONS.mine}</span><span class="tile-tag">${escapeHtml(g.legendMine)}</span>`;
          btn.setAttribute('aria-label', `${tile.index + 1} ${g.legendMine}`);
        } else if (tile.kind === 'trap') {
          btn.classList.add('state-trap');
          btn.innerHTML = `<span class="tile-icon">${ICONS.trap}</span><span class="tile-tag">${escapeHtml(g.legendBlame)}</span>`;
          btn.setAttribute('aria-label', `${tile.index + 1} ${g.legendBlame}`);
        } else if (tile.kind === 'shield') {
          btn.classList.add('state-shield');
          btn.innerHTML = `<span class="tile-icon">${ICONS.shield}</span><span class="tile-tag">${escapeHtml(g.legendShield)}</span>`;
          btn.setAttribute('aria-label', `${tile.index + 1} ${g.legendShield}`);
        } else if (tile.kind === 'scanner') {
          btn.classList.add('state-scanner');
          btn.innerHTML = `<span class="tile-icon">${ICONS.scanner}</span><span class="tile-tag">${escapeHtml(g.legendScan)}</span>`;
          btn.setAttribute('aria-label', `${tile.index + 1} ${g.legendScan}`);
        } else {
          btn.classList.add('state-safe');
          btn.innerHTML = `<span class="tile-icon">${ICONS.safe}</span>`;
          btn.setAttribute('aria-label', `${tile.index + 1} ${g.legendSafe}`);
        }
      } else {
        const num = String(tile.index + 1).padStart(2, '0');
        btn.innerHTML = `<span class="tile-num">${num}</span>`;
        if (game.phase === 'scanPick') {
          if (scanSet.has(tile.index)) {
            btn.classList.add('is-scan-target');
          } else {
            btn.classList.add('is-scan-dim');
            btn.disabled = true;
          }
        }
        btn.setAttribute('aria-label', `#${tile.index + 1}`);
        btn.addEventListener('click', () => onTileClick(tile.index));
      }
      grid.append(btn);
    }

    const row = document.getElementById('playPlayers');
    row.replaceChildren();
    for (const pl of game.players) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'play-pill' + (pl.index === game.currentPlayer ? ' is-active' : '');
      pill.title = g.renameTitle;
      const name = document.createElement('span');
      name.textContent = playerName(pl.index);
      pill.append(name);
      if (pl.shields > 0) {
        const sh = document.createElement('span');
        sh.className = 'pill-shields';
        sh.innerHTML = ICONS.shieldTiny + `<span>${pl.shields}</span>`;
        sh.setAttribute('aria-label', `${g.shieldBadge} ${pl.shields}`);
        pill.append(sh);
      }
      if (pl.pendingBlame > 0) {
        const bl = document.createElement('span');
        bl.className = 'pill-blame';
        bl.textContent = fmt(g.blameBadge, { n: pl.pendingBlame + 1 });
        pill.append(bl);
      }
      pill.addEventListener('click', () => {
        if (game && !game.ended && game.phase === 'play') openRenameModal(pl.index);
      });
      row.append(pill);
    }

    syncHeartbeat();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function setScanPeek(peeking) {
    if (!game) return;
    const card = document.getElementById('scanModalCard');
    const heading = document.getElementById('scanHeading');
    const icon = document.getElementById('scanResultIcon');
    const sub = document.getElementById('scanSub');
    const g = ui();
    card.dataset.peeking = peeking ? 'true' : 'false';
    if (peeking) {
      const isMine = Boolean(game.scanPeekMine);
      heading.textContent = isMine ? g.scanResultMine : g.scanResultSafe;
      heading.classList.toggle('is-mine', isMine);
      heading.classList.toggle('is-safe', !isMine);
      icon.className = 'modal-svg ' + (isMine ? 'modal-svg-danger' : 'modal-svg-safe');
      icon.innerHTML = isMine ? ICONS.mine : ICONS.safe;
      sub.textContent = fmt(g.scanResultNote, { player: playerName(game.currentPlayer) });
    } else {
      heading.textContent = g.scanReadyTitle;
      heading.classList.remove('is-mine', 'is-safe');
      icon.className = 'modal-svg modal-svg-brass';
      icon.innerHTML = ICONS.scanner;
      sub.textContent = fmt(g.scanHoldHint, { player: playerName(game.currentPlayer) });
    }
  }

  function onTileClick(idx) {
    if (!game || game.ended || inputLocked) return;
    const tile = game.tiles[idx];
    if (!tile || tile.revealed) return;

    if (game.phase === 'scanPick') {
      if (!game.scanTargets.includes(idx)) return;
      inputLocked = true;
      sfx('scan');
      game.scansUsed++;
      game.phase = 'scanReveal';
      game.scanPeekMine = tile.kind === 'mine';
      setScanPeek(false);
      openModal('scanModal', '#btnScanHold');
      setTimeout(() => { inputLocked = false; }, 120);
      return;
    }

    if (game.phase !== 'play') return;
    inputLocked = true;
    const actor = game.players[game.currentPlayer];

    if (tile.kind === 'mine') {
      if (actor.shields > 0) {
        sfx('trap');
        vibrate([90, 50, 90]);
        game.pendingMineIdx = idx;
        game.phase = 'shieldDecision';
        const otherHidden = game.tiles.some((t, i) => i !== idx && !t.revealed && t.kind !== 'mine');
        document.getElementById('mineShieldSub').textContent = fmt(
          otherHidden ? ui().mineShieldSub : ui().mineShieldDefusedOnly,
          { player: playerName(actor.index), count: actor.shields }
        );
        openModal('mineShieldModal', '#btnUseShield');
        setTimeout(() => { inputLocked = false; }, 120);
        return;
      }
      detonateMine(idx, actor);
      return;
    }

    tile.revealed = true;
    tile.revealedBy = actor.index;
    actor.safeFlipped++;
    game.clearedSafe++;

    if (tile.kind === 'safe') {
      sfx('safe');
      vibrate(25);
      completeOneFlip();
    } else if (tile.kind === 'trap') {
      sfx('trap');
      vibrate([40, 30, 40]);
      if (game.players.length === 2) {
        const targetIdx = 1 - game.currentPlayer;
        const target = game.players[targetIdx];
        target.pendingBlame = Math.min(3, target.pendingBlame + 1);
        target.lastBlameBy = game.currentPlayer;
        target.lastBlameSource = 'blame';
        game.blameEvents.push({ by: game.currentPlayer, target: targetIdx, source: 'blame' });
        showToast(fmt(ui().blameAutoToast, { target: playerName(targetIdx), count: target.pendingBlame + 1 }));
        completeOneFlip();
      } else {
        game.phase = 'blame';
        renderPlay();
        openBlameModal();
        setTimeout(() => { inputLocked = false; }, 120);
      }
    } else if (tile.kind === 'shield') {
      sfx('shield');
      vibrate(45);
      if (actor.shields < MAX_SHIELDS) {
        actor.shields++;
        document.getElementById('shieldGotSub').textContent = ui().shieldGotSub;
      } else {
        document.getElementById('shieldGotSub').textContent = ui().shieldGotFull;
      }
      game.phase = 'shieldGot';
      renderPlay();
      openModal('shieldGotModal', '#btnShieldGotOk');
      setTimeout(() => { inputLocked = false; }, 120);
    } else if (tile.kind === 'scanner') {
      sfx('scan');
      vibrate(35);
      const adj = getAdjacentIndices(idx, game.boardSize, 4).filter(i => !game.tiles[i].revealed);
      if (adj.length) {
        game.scanTargets = adj;
        game.scanFallback = false;
      } else {
        const anyHidden = game.tiles.filter(t => !t.revealed).map(t => t.index);
        if (!anyHidden.length) {
          completeOneFlip();
          return;
        }
        game.scanTargets = anyHidden;
        game.scanFallback = true;
      }
      game.phase = 'scanPick';
      renderPlay();
      setTimeout(() => { inputLocked = false; }, 120);
    }
  }

  function openBlameModal() {
    const box = document.getElementById('blameTargets');
    box.replaceChildren();
    for (const pl of game.players) {
      if (pl.index === game.currentPlayer) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'target-btn';
      btn.textContent = ui().blameConfirmPrefix + playerName(pl.index);
      btn.addEventListener('click', () => assignBlame(pl.index));
      box.append(btn);
    }
    openModal('blameModal', '.target-btn');
  }

  function assignBlame(targetIdx) {
    if (!game || game.phase !== 'blame') return;
    const target = game.players[targetIdx];
    target.pendingBlame = Math.min(3, target.pendingBlame + 1);
    target.lastBlameBy = game.currentPlayer;
    target.lastBlameSource = 'blame';
    game.blameEvents.push({ by: game.currentPlayer, target: targetIdx, source: 'blame' });
    closeModal('blameModal');
    game.phase = 'play';
    sfx('tap');
    completeOneFlip();
  }

  function useShieldToPass() {
    if (!game || game.phase !== 'shieldDecision') return;
    const actor = game.players[game.currentPlayer];
    const idx = game.pendingMineIdx;
    closeModal('mineShieldModal');
    actor.shields = Math.max(0, actor.shields - 1);
    actor.minesBlocked++;
    game.shieldsUsed++;
    const res = relocateMineForShield(game.tiles, idx);
    game.tiles[idx].revealedBy = actor.index;
    game.pendingMineIdx = null;
    game.phase = 'play';
    sfx('shield');
    vibrate([60, 40, 60]);

    const nextIdx = (game.currentPlayer + 1) % game.players.length;
    const nextPl = game.players[nextIdx];
    if (!res.relocated) {
      const remainingMines = game.tiles.filter(t => !t.revealed && t.kind === 'mine').length;
      if (remainingMines === 0) {
        finishGame('safe');
        return;
      }
      const hiddenLeft = getHiddenCount(game.tiles);
      if (hiddenLeft <= 1) {
        showToast(fmt(ui().mineDefusedLastToast, { left: hiddenLeft, next: playerName(nextIdx) }));
        game.flipsRemaining = 1;
        advanceTurnTo(nextIdx);
        return;
      }
    }
    nextPl.pendingBlame = Math.min(3, nextPl.pendingBlame + 1);
    nextPl.lastBlameBy = actor.index;
    nextPl.lastBlameSource = 'shield';
    game.blameEvents.push({ by: actor.index, target: nextIdx, source: 'shield' });
    showToast(fmt(ui().mineRelocatedToast, { next: playerName(nextIdx), count: 1 + nextPl.pendingBlame }));
    game.flipsRemaining = 1;
    advanceTurnTo(nextIdx);
  }

  function detonateMine(idx, actor) {
    clearDetonateTimer();
    stopHeartbeat();
    inputLocked = true;
    game.ended = true;
    game.tiles[idx].revealed = true;
    game.tiles[idx].revealedBy = actor.index;
    actor.detonated = true;
    game.detonatedTile = idx;
    game.detonatedBy = actor.index;
    if (game.activeBlameBy !== null && game.activeBlameBy !== actor.index) {
      game.fatalBlame = {
        type: game.activeBlameSource === 'shield' ? 'shieldPass' : 'forced',
        by: game.activeBlameBy,
        victim: actor.index
      };
    }
    renderPlay();
    sfx('boom');
    vibrate([180, 70, 260, 80, 420]);
    triggerBlastFlash();
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const pauseMs = reduced ? 350 : 950;
    detonateTimer = setTimeout(() => {
      detonateTimer = null;
      if (!game) return;
      finishGame('boom');
    }, pauseMs);
  }

  function checkAllSafeCleared() {
    return game.tiles.every(t => t.revealed || t.kind === 'mine');
  }

  function completeOneFlip() {
    if (checkAllSafeCleared()) {
      sfx('win');
      finishGame('safe');
      return;
    }
    game.flipsRemaining = Math.max(0, game.flipsRemaining - 1);
    if (game.flipsRemaining > 0) {
      inputLocked = false;
      renderPlay();
      return;
    }
    advanceTurnTo((game.currentPlayer + 1) % game.players.length);
  }

  function advanceTurnTo(nextIdx) {
    game.currentPlayer = nextIdx;
    const pl = game.players[nextIdx];
    if (pl.pendingBlame > 0) {
      game.flipsRemaining = 1 + pl.pendingBlame;
      game.activeBlameBy = pl.lastBlameBy;
      game.activeBlameSource = pl.lastBlameSource;
      pl.pendingBlame = 0;
      pl.lastBlameBy = null;
      pl.lastBlameSource = null;
    } else {
      game.flipsRemaining = 1;
      game.activeBlameBy = null;
      game.activeBlameSource = null;
    }
    inputLocked = false;
    renderPlay();
  }

  function finishGame(outcome) {
    stopHeartbeat();
    closeAllModals();
    game.ended = true;
    game.outcome = outcome;
    inputLocked = false;
    showScreen('result');
    renderResult();
  }

  function formatBlameSummary(info) {
    const g = ui();
    if (!info || info.type === 'none') return g.statBlameNone;
    if (info.type === 'forced') return fmt(g.statBlameForced, { by: playerName(info.by), victim: playerName(info.victim) });
    if (info.type === 'shieldPass') return fmt(g.statBlameShieldPass, { by: playerName(info.by), victim: playerName(info.victim) });
    return fmt(g.statBlameCount, { by: playerName(info.by), count: info.count });
  }

  function renderResult() {
    if (!game) return;
    const g = ui();
    const banner = document.getElementById('resultBanner');
    banner.classList.toggle('is-boom', game.outcome === 'boom');
    banner.classList.toggle('is-safe', game.outcome === 'safe');
    document.getElementById('resultIcon').innerHTML = game.outcome === 'boom' ? ICONS.mine : ICONS.safe;

    if (game.outcome === 'boom') {
      document.getElementById('resultTitle').textContent = fmt(g.resultBoomTitle, { player: playerName(game.detonatedBy) });
      document.getElementById('resultSub').textContent = fmt(g.resultBoomSub, { tile: game.detonatedTile + 1 });
    } else {
      document.getElementById('resultTitle').textContent = g.resultSafeTitle;
      document.getElementById('resultSub').textContent = g.resultSafeSub;
    }

    const totalNonMine = getTotalNonMine(game.tiles);
    document.getElementById('valResSurvived').textContent = `${game.clearedSafe}/${totalNonMine}`;
    document.getElementById('valResShields').textContent = String(game.shieldsUsed);
    document.getElementById('valResScans').textContent = String(game.scansUsed);
    document.getElementById('valResBlame').textContent = formatBlameSummary(resolveFatalBlame(game));

    // Mini revealed board
    const grid = document.getElementById('resultBoardGrid');
    grid.replaceChildren();
    for (const tile of game.tiles) {
      const cell = document.createElement('div');
      cell.className = 'tile is-revealed';
      if (tile.blocked) {
        cell.classList.add('state-blocked');
        cell.innerHTML = `<span class="tile-icon">${ICONS.blocked}</span>`;
      } else if (tile.kind === 'mine') {
        cell.classList.add('state-mine');
        cell.innerHTML = `<span class="tile-icon">${ICONS.mine}</span>`;
      } else if (tile.kind === 'trap') {
        cell.classList.add('state-trap');
        cell.innerHTML = `<span class="tile-icon">${ICONS.trap}</span>`;
      } else if (tile.kind === 'shield') {
        cell.classList.add('state-shield');
        cell.innerHTML = `<span class="tile-icon">${ICONS.shield}</span>`;
      } else if (tile.kind === 'scanner') {
        cell.classList.add('state-scanner');
        cell.innerHTML = `<span class="tile-icon">${ICONS.scanner}</span>`;
      } else {
        cell.classList.add('state-safe');
        cell.innerHTML = `<span class="tile-icon">${ICONS.safe}</span>`;
      }
      grid.append(cell);
    }

    const legend = document.getElementById('boardLegend');
    const items = [
      ['#5e9e82', g.legendSafe],
      ['#d94a38', g.legendMine]
    ];
    if (game.cardsEnabled) {
      items.push(['#c8a15a', g.legendBlame], ['#ddba77', g.legendShield], ['#8cb8c6', g.legendScan]);
    }
    if (game.shieldsUsed > 0) items.push(['#c8a15a', g.legendBlocked]);
    legend.replaceChildren();
    for (const [color, label] of items) {
      const el = document.createElement('span');
      el.className = 'legend-item';
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = color;
      el.append(dot, document.createTextNode(label));
      legend.append(el);
    }

    // Player ledger
    const ledger = document.getElementById('resultLedger');
    ledger.replaceChildren();
    const sorted = game.players.slice().sort((a, b) => Number(a.detonated) - Number(b.detonated) || b.safeFlipped - a.safeFlipped || a.index - b.index);
    for (const pl of sorted) {
      const li = document.createElement('li');
      li.className = 'ledger-row' + (pl.detonated ? ' is-boom' : '');
      const left = document.createElement('strong');
      left.textContent = playerName(pl.index);
      const right = document.createElement('span');
      right.className = 'ledger-meta';
      const parts = [fmt(g.safeCountShort, { n: pl.safeFlipped })];
      if (pl.minesBlocked > 0) parts.push(fmt(g.statusBlocked, { n: pl.minesBlocked }));
      parts.push(pl.detonated ? g.statusDetonated : g.statusSurvived);
      right.textContent = parts.join(' · ');
      li.append(left, right);
      ledger.append(li);
    }
  }

  // ======================== EVENT WIRING ========================
  document.getElementById('btnBoard16').addEventListener('click', () => {
    setup.boardSize = 16; saveSetup(); sfx('tap'); renderSetup();
  });
  document.getElementById('btnBoard20').addEventListener('click', () => {
    setup.boardSize = 20; saveSetup(); sfx('tap'); renderSetup();
  });
  document.getElementById('btnMine1').addEventListener('click', () => {
    setup.mineCount = 1; saveSetup(); sfx('tap'); renderSetup();
  });
  document.getElementById('btnMine2').addEventListener('click', () => {
    setup.mineCount = 2; saveSetup(); sfx('tap'); renderSetup();
  });
  document.getElementById('btnPMinus').addEventListener('click', () => {
    if (setup.playerCount > 2) { setup.playerCount--; saveSetup(); sfx('tap'); renderSetup(); }
  });
  document.getElementById('btnPPlus').addEventListener('click', () => {
    if (setup.playerCount < 8) { setup.playerCount++; saveSetup(); sfx('tap'); renderSetup(); }
  });
  document.getElementById('btnToggleCards').addEventListener('click', () => {
    setup.cardsEnabled = !setup.cardsEnabled; saveSetup(); sfx('tap'); renderSetup();
  });
  document.getElementById('btnSound').addEventListener('click', () => {
    setup.soundEnabled = !setup.soundEnabled;
    saveSetup();
    renderSoundButton();
    if (setup.soundEnabled) sfx('tap');
    syncHeartbeat();
  });
  document.getElementById('btnToggleNames').addEventListener('click', () => {
    const wrap = document.getElementById('setupRosterWrap');
    const btn = document.getElementById('btnToggleNames');
    const nextOpen = wrap.hidden;
    wrap.hidden = !nextOpen;
    btn.setAttribute('aria-expanded', String(nextOpen));
    sfx('tap');
  });
  document.getElementById('btnQuickLang').addEventListener('click', () => {
    const next = activeLang === 'zh-TW' ? 'en' : 'zh-TW';
    manualLang = next;
    safeSet(LANG_KEY, next);
    langSelect.value = next;
    sfx('tap');
    applyLanguage();
  });
  document.getElementById('btnStartGame').addEventListener('click', startNewGame);
  document.getElementById('btnShareApp').addEventListener('click', () => shareOrCopy(ui().shareText, ui().copiedLink));
  document.getElementById('btnPlayAgain').addEventListener('click', startNewGame);
  document.getElementById('btnBackSetup').addEventListener('click', () => { clearDetonateTimer(); sfx('tap'); showScreen('setup'); });
  document.getElementById('btnShareResult').addEventListener('click', () => {
    if (!game) return;
    const totalNonMine = getTotalNonMine(game.tiles);
    const outcome = game.outcome === 'boom'
      ? fmt(ui().resultBoomTitle, { player: playerName(game.detonatedBy) })
      : ui().resultSafeTitle;
    const line = fmt(ui().resultShareLine, {
      outcome,
      cleared: game.clearedSafe,
      total: totalNonMine,
      mvp: formatBlameSummary(resolveFatalBlame(game))
    });
    const rows = [];
    for (let r = 0; r < game.tiles.length; r += 4) {
      rows.push(game.tiles.slice(r, r + 4).map(t => {
        if (t.blocked) return '🛡️';
        if (t.kind === 'mine') return t.index === game.detonatedTile ? '💥' : '💣';
        if (!t.revealed) return '⬛';
        if (t.kind === 'safe') return '🟩';
        return '🟨';
      }).join(''));
    }
    shareOrCopy(`${line}\n${rows.join('\n')}`, ui().copiedResult);
  });

  // Modals
  document.getElementById('btnShieldGotOk').addEventListener('click', () => {
    if (!game || game.phase !== 'shieldGot') return;
    closeModal('shieldGotModal');
    game.phase = 'play';
    sfx('tap');
    completeOneFlip();
  });
  const scanHoldBtn = document.getElementById('btnScanHold');
  const startPeek = e => {
    if (!game || game.phase !== 'scanReveal') return;
    if (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter') return;
    if (e.type === 'keydown') e.preventDefault();
    setScanPeek(true);
  };
  const stopPeek = () => {
    if (!game || game.phase !== 'scanReveal') return;
    setScanPeek(false);
  };
  scanHoldBtn.addEventListener('pointerdown', startPeek);
  scanHoldBtn.addEventListener('pointerup', stopPeek);
  scanHoldBtn.addEventListener('pointerleave', stopPeek);
  scanHoldBtn.addEventListener('pointercancel', stopPeek);
  scanHoldBtn.addEventListener('keydown', startPeek);
  scanHoldBtn.addEventListener('keyup', stopPeek);
  scanHoldBtn.addEventListener('blur', stopPeek);

  document.getElementById('btnScanClose').addEventListener('click', () => {
    if (!game || game.phase !== 'scanReveal') return;
    setScanPeek(false);
    closeModal('scanModal');
    game.scanTargets = [];
    game.phase = 'play';
    sfx('tap');
    completeOneFlip();
  });
  document.getElementById('btnUseShield').addEventListener('click', useShieldToPass);
  document.getElementById('btnAcceptBoom').addEventListener('click', () => {
    if (!game || game.phase !== 'shieldDecision') return;
    const idx = game.pendingMineIdx;
    closeModal('mineShieldModal');
    game.pendingMineIdx = null;
    detonateMine(idx, game.players[game.currentPlayer]);
  });

  // Rename
  document.getElementById('btnRenameCancel').addEventListener('click', closeRenameModal);
  document.getElementById('btnRenameSave').addEventListener('click', () => {
    if (editingPlayerIdx !== null) {
      setup.names[editingPlayerIdx] = document.getElementById('renameInput').value.trim().slice(0, 10);
      saveSetup();
      renderSetup();
      if (game && currentScreen === 'play') renderPlay();
      if (game && currentScreen === 'result') renderResult();
    }
    closeRenameModal();
  });
  document.getElementById('renameInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btnRenameSave').click();
  });

  // Restart confirm
  document.getElementById('btnRestartTop').addEventListener('click', () => {
    openModal('restartModal', '#btnRestartCancel');
  });
  document.getElementById('btnRestartCancel').addEventListener('click', () => {
    closeModal('restartModal');
  });
  document.getElementById('btnRestartConfirm').addEventListener('click', () => {
    clearDetonateTimer();
    closeModal('restartModal');
    stopHeartbeat();
    game = null;
    showScreen('setup');
  });

  // Help dialog
  const helpDialog = document.getElementById('helpDialog');
  document.getElementById('help').addEventListener('click', () => helpDialog.showModal());

  // Language select
  langSelect.addEventListener('change', () => {
    const val = langSelect.value;
    if (val === 'auto') {
      manualLang = null;
      safeRemove(LANG_KEY);
    } else {
      manualLang = val;
      safeSet(LANG_KEY, val);
    }
    applyLanguage();
  });

  // Keyboard shortcuts (?, Esc)
  document.addEventListener('keydown', e => {
    const tag = document.activeElement?.tagName;
    if (e.key === '?' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !helpDialog.open) {
      e.preventDefault();
      helpDialog.showModal();
    } else if (e.key === 'Escape') {
      if (!document.getElementById('renameModal').hidden) closeRenameModal();
      else if (!document.getElementById('restartModal').hidden) document.getElementById('restartModal').hidden = true;
      else if (helpDialog.open) helpDialog.close();
    }
  });

  document.addEventListener('visibilitychange', syncHeartbeat);

  // Global error boundary
  function showErrorBoundary() {
    const eb = document.getElementById('errorBoundary');
    if (eb) eb.hidden = false;
  }
  window.addEventListener('error', showErrorBoundary);
  window.addEventListener('unhandledrejection', showErrorBoundary);
  document.getElementById('btnErrorReload').addEventListener('click', () => {
    clearDetonateTimer();
    stopHeartbeat();
    closeAllModals();
    game = null;
    setup = loadSetup();
    applyLanguage();
    showScreen('setup');
    document.getElementById('errorBoundary').hidden = true;
  });
  document.getElementById('btnErrorReset').addEventListener('click', () => {
    clearDetonateTimer();
    safeRemove(STORAGE_KEY);
    safeRemove(LANG_KEY);
    manualLang = null;
    stopHeartbeat();
    closeAllModals();
    game = null;
    setup = defaultSetup();
    populateLanguageSelect();
    applyLanguage();
    showScreen('setup');
    document.getElementById('errorBoundary').hidden = true;
  });
  document.getElementById('btnErrorClose').addEventListener('click', () => {
    document.getElementById('errorBoundary').hidden = true;
  });

  // Boot
  populateLanguageSelect();
  applyLanguage();
  showScreen('setup');
}
