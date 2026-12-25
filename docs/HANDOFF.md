# 專案交接（table-mines）

## 目標與使用情境
B 級飯局 KTV 零發言門檻策略翻牌地雷：**table-mines（黑金掃雷｜Table Mines）**。一機平放桌中，2–8 人輪流單手點石板大磚格。

## 目前狀態
- **版本**：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne`）
- **狀態**：已發布上線並排入公開目錄投遞箱（id `18`，`status: pending`），Local 清單已刷新。
- **GitHub 儲存庫**：`https://github.com/peterkuo/table-mines`（公開、`main` 根目錄 Pages、`https_enforced: true`）
- **正式網址**：`https://peterkuo.github.io/table-mines/`
- **產品發布提交雜湊**：`5d5aa2d7060325e8ae663117b91097facfcf8212`
- **Pages 建置狀態**：`gh api repos/peterkuo/table-mines/pages/builds/latest` 回報 `status: "built"`、`duration: 30288ms`、`error: null`（`commit: 5d5aa2d...`）。

## 檔案分工與資料保存
- `index.html` / `style.css` / `app.js` / `game-i18n.js`：主介面、霧黑石板黃銅樣式、遊戲核心狀態機與 WebAudio 音效引擎、`zh-TW`/`en` 完整遊戲文案。
- `locales.js` / `site.js` / `sw.js` / `download.js` / `versions.js`：18 語系系統殼、GoatCounter 僅限正式站 `/table-mines/` 統計、R037 更新隔離與離線單檔機制。
- `localStorage`：`table-mines:setup`（帶 `schemaVersion: 1`）與 `table-mines:lang`，全包 `try/catch`。
- 離線單檔：`offline.html`（由 `node tools/offline.mjs` / `prepare-preview.mjs` 產生，保留 `moreApps` 與 `feedback` 白名單連結）。

## 授權、署名與素材來源
- MIT License © 2026 TaiOne，頁首純文字 `v001 · Beta by TaiOne`（不可點擊），「？」底部含意見許願箱與公開清單連結。
- 圖示（180/192/512 PNG）由 `tools/icons.mjs` 原創程式繪製，UI 圖示為內嵌線條 SVG，音效為純 WebAudio 即時合成，零第三方執行期依賴。

## 驗證結果
- `node --test tools/verify.mjs`：15/15 PASS（18 語系殼、Beta 頁首、離線單檔與白名單、SW 資產一致性、GoatCounter 隔離、核心遊戲邏輯不變量、TASTE 基線）。
- `node tools/stability-lint.mjs table-mines`：0 error, 0 warn。
- `node tools/smoke.mjs`（CDP）：桌機 `1280×800`、手機 `390×844`、完整翻磚與策略卡 modal 流程、語系切換（`zh-TW`/`de`/`ar`/`en`）、損毀 `localStorage` 復原、`file://` 離線單檔互動全過，0 `console.error` / 0 `pageerror`。
- `node tools/stability-smoke.mjs table-mines`：5/5 gates PASS。
- `node tools/knowledge-check.mjs table-mines`：0 error, 0 warn。
- **未實測項目（誠實標註）**：
  - 本機網路環境直連 `peterkuo.github.io:443` 逾時（curl / Invoke-WebRequest / undici fetch 皆 timeout），故正式站 HTTP GET 抽檢尚未於本機完成；已透過 GitHub Pages API 確認 `status: "built"` 且提交雜湊一致，建議後續於手機或外網環境開站複驗一次。
  - iOS / Android 實機音效、震動與加入主畫面流程待實機驗收。

## 已知限制與下一步
- 本機 GitHub OAuth Token 未含 `workflow` scope，首版已移除 `.github/workflows/verify.yml`（待日後具備 `workflow` 權限再補回 CI workflow）。
- Beta 期僅提供 `zh-TW` 與 `en` 完整遊戲內文（其餘 16 語系系統殼齊備、遊戲內文回退英文）；轉正前補齊 18 語系遊戲文案與實機驗收，並通過 5 角色黑盒假人驗貨（Persona QA）。
- 公開目錄由 `webApps` 專屬窗口後續 `directory-queue.mjs flush` 批次消化上架（已入隊 id `18`）。
