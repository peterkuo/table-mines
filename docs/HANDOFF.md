# 專案交接（table-mines）

## 目標與使用情境
B 級飯局 KTV 零發言門檻策略翻牌地雷：**table-mines（黑金掃雷｜Table Mines）**。一機平放桌中，2–8 人輪流單手點石板大磚格。

## 目前狀態
- **版本**：`v002 · Beta`（`version.js` 為 `const RELEASE = 'v002';`，頁首顯示 `v002 · Beta by TaiOne`）
- **最新修繕（v002，依 `docs/REVIEW.md` 完成關鍵 Bug 與 Top 3）**：
  - 補上踩雷引爆定格停頓（`950ms`，`prefers-reduced-motion` 為 `350ms`），大棋盤先亮出 `.is-detonated` 紅底地雷格再轉進結算頁。
  - 修正最後一格拆彈分母重複扣減 Bug（抽出 `getTotalNonMine()`，避免 `kind === 'mine' && blocked === true` 被扣 2 次出現 `15/14`）；`relocateMineForShield()` 優先交換純 `safe` 格避免吃掉未開策略卡；雙雷局只剩 1 格暗磚拆彈不再疊加連點 ×2；`mineRelocatedToast` 改為動態帶入實際連點次數 `{count}`。
  - 精簡開局頁與頂列：`#btnShareApp` 與 18 語系 `#language` 收進 `#helpDialog` 頂端，頂列改為極簡 `繁中/EN` 切換鈕；`#setupPlayerChips` 預設收合並開放對局頁 `#playPlayers` 點擊改名。
  - 掃描儀 `#scanModal` 改為「按住偷看、放開即遮蔽」（Hold to Peek）；2 人局抽到嫁禍卡直接發動＋Toast 免跳單按鈕彈窗；Modal 開啟自動 `.focus()` 並於關閉還原；`#toast` 升級 `popover="manual"`（R098）；結算分享字串附簡潔 4 欄文字盤面圖。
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

## 驗證結果（v002）
- `node --test tools/verify.mjs`：15/15 PASS（含 `getTotalNonMine` 拆彈分母不重複扣減與 `relocateMineForShield` 優先交換純安全格測試）。
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs table-mines`：0 error, 0 warn（已落實 R098 `popover="manual"`）。
- `node tools/smoke.mjs`（CDP）：桌機 `1280×800`、手機 `390×844`、完整翻磚與策略卡 modal 流程（含引爆定格與 Help 內語系／分享檢查）、語系切換（`zh-TW`/`de`/`ar`/`en`）、損毀 `localStorage` 復原、`file://` 離線單檔互動全過，0 `console.error` / 0 `pageerror`。
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs table-mines`：5/5 gates PASS。
- `node tools/knowledge-check.mjs table-mines`：0 error, 0 warn。
- **未實測項目（誠實標註）**：
  - 本機網路環境直連 `peterkuo.github.io:443` 逾時（curl / Invoke-WebRequest / undici fetch 皆 timeout），故正式站 HTTP GET 抽檢尚未於本機完成；已透過 GitHub Pages API 確認 `status: "built"` 且提交雜湊一致，建議後續於手機或外網環境開站複驗一次。
  - iOS / Android 實機音效、震動與加入主畫面流程待實機驗收。

## 已知限制與下一步
- 本機 GitHub OAuth Token 未含 `workflow` scope，首版已移除 `.github/workflows/verify.yml`（待日後具備 `workflow` 權限再補回 CI workflow）。
- Beta 期僅提供 `zh-TW` 與 `en` 完整遊戲內文（其餘 16 語系系統殼齊備、遊戲內文回退英文）；轉正前補齊 18 語系遊戲文案與實機驗收，並通過 5 角色黑盒假人驗貨（Persona QA）。
- 公開目錄由 `webApps` 專屬窗口後續 `directory-queue.mjs flush` 批次消化上架（已入隊 id `18`）。
