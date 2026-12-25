# 專案交接（table-mines）

## 目標與使用情境
B 級飯局 KTV 零發言門檻策略翻牌地雷：**table-mines（黑金掃雷｜Table Mines）**。一機平放桌中，2–8 人輪流單手點石板大磚格。

## 目前狀態
- 版本：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`）
- 狀態：開發完成待驗證與發布（本機 Git 與 GitHub Pages 將於本次流程接續執行）
- 正式網址：`https://peterkuo.github.io/table-mines/`
- GitHub 儲存庫：`peterkuo/table-mines`（公開、`main` 根目錄 Pages）

## 檔案分工與資料保存
- `index.html` / `style.css` / `app.js` / `game-i18n.js`：主介面、霧黑石板黃銅樣式、遊戲核心狀態機與 WebAudio 音效引擎、`zh-TW`/`en` 完整遊戲文案。
- `locales.js` / `site.js` / `sw.js` / `download.js` / `versions.js`：18 語系系統殼、GoatCounter 僅限正式站統計、R037 更新隔離與離線單檔機制。
- `localStorage`：`table-mines:setup`（帶 `schemaVersion: 1`）與 `table-mines:lang`，全包 `try/catch`。
- 離線單檔：`offline.html`（由 `node tools/offline.mjs` / `prepare-preview.mjs` 產生，保留 `moreApps` 與 `feedback` 白名單連結）。

## 授權、署名與素材來源
- MIT License © 2026 TaiOne，頁首純文字 `v001 · Beta by TaiOne`（不可點擊），「？」底部含意見許願箱與公開清單連結。
- 圖示（180/192/512 PNG）由 `tools/icons.mjs` 原創程式繪製，UI 圖示為內嵌線條 SVG，音效為純 WebAudio 即時合成，零第三方執行期依賴。

## 驗證與發布指令
- `node tools/icons.mjs`
- `node tools/prepare-preview.mjs`
- `node --test tools/verify.mjs`
- `node tools/smoke.mjs`（含桌機 1280×800、手機 390×844、語系切換、損毀儲存容錯、`file://` 離線互動）
- 發布驗證後透過 `directory-queue.mjs enqueue` 投遞公開目錄佇列並刷新 Local。

## 已知限制與下一步
- Beta 期僅提供 `zh-TW` 與 `en` 完整遊戲內文（其餘 16 語系系統殼齊備、遊戲內文回退英文）；轉正前補齊 18 語系遊戲文案與實機 iOS/Android 震動／音效手感驗收，並通過 Persona QA。
