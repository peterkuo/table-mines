# Table Mines (v002 · Beta)

Live app: **https://peterkuo.github.io/table-mines/**

A minimal tabletop flip-tile bluff game built for one phone laid flat on the table — designed for dinners, bars, and KTV nights where nobody wants to explain rules or talk on mic.

## Highlights

- **3-second setup:** Choose board size (`4×4` 16 tiles or `4×5` 20 tiles), mine count (`1 Mine` Classic or `2 Mines` High Pressure), player count (`2–8`), and optional **Strategy Cards**.
- **Strategy cards beyond pure luck:**
  - **Blame Card** — Pick any other player to flip **2 tiles in a row** on their next turn. Hits during a forced turn are tracked as the round's most lethal blame.
  - **Immunity Shield** — Hold up to 2 shields. Stepping on a mine lets you spend 1 shield to **secretly re-hide that mine** among remaining hidden tiles and pass a forced double-flip to the next player.
  - **Scanner** — Peek privately at an adjacent hidden tile (or any hidden tile if none are adjacent). Shows only **SAFE** or **DANGER**, then hides immediately.
- **Tension audio & feedback:** Tactile matte slate tiles with brushed brass accents, Web Audio synthesized effects (no external audio files, no silent keep-alive audio), automatic low-frequency **heartbeat** when 3–4 tiles remain, full-screen blast flash, siren sweep, and vibration on detonation (respects `prefers-reduced-motion`).
- **One-hand & accessible:** Large `≥ 44px` tile targets, tabular monospace counters, keyboard support (`?` Help, `Esc` close, `Ctrl/⌘+S` offline HTML, `Tab` + `Enter/Space` tiles).
- **100% offline & zero tracking leaks:** Works offline via Service Worker or single-file `offline.html`. No runtime CDN dependencies, no login, no server storage.

## Platform & Home Screen

- Works on iPhone, iPad, Android phones/tablets, and desktop browsers.
- **iPhone / iPad:** Open in Safari → Share → Add to Home Screen.
- **Android:** Open in Chrome → `⋮` menu → Install / Add to Home screen.
- **Offline single-file:** Open Help (`?`) → Download offline HTML (or press `Ctrl+S` / `⌘+S`).

## Languages

- Full game UI in **English (`en`)** and **Traditional Chinese (`zh-TW`)**, with **18-language** system shell (language selector, Help update/install controls, feedback link, and public directory names).

## Privacy & Analytics

- Player labels and preferences are stored only in your browser's `localStorage` (`table-mines:setup`, `table-mines:lang`).
- Online page views on `https://peterkuo.github.io/table-mines/` are counted anonymously via GoatCounter (`p=/table-mines/`, `t=table-mines`, no URL parameters, no personal data, excluded on localhost/offline/files).

## Development & Verification

```sh
node tools/icons.mjs          # regenerate PNG icons (180, 192, 512)
node tools/prepare-preview.mjs # rebuild offline.html and confirm version
node --test tools/verify.mjs  # static, offline, 18-locale & core invariant tests
node tools/smoke.mjs          # headless Chromium desktop + mobile + offline check
node tools/preview.mjs        # local preview server
```

## Author & License

I write under the pen name **TaiOne**, which sounds like Taiwan. Hope you enjoy these little tools — and maybe like Taiwan a little more too.

Licensed under the [MIT License](LICENSE) © 2026 TaiOne.
