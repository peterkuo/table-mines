# table-mines（黑金掃雷｜Table Mines）專案規範

本專案為獨立靜態 Web App，遵循同層 `../webapp-kit/AGENTS.md`、`docs/TASTE.md`、`publishing.md` 與 `docs/LOCKING.md`。

## 專案定位與例外

- **定位**：B 級飯局 KTV 零發言門檻策略翻牌地雷遊戲（一機平放桌中單手點）。
- **視覺**：嚴守 `TASTE.md`，採霧黑玄武岩板＋刷絲黃銅鑲邊＋象牙刻字質感，全線條感 SVG 圖示，禁用廉價 emoji 當主介面圖示與浮誇霓虹。
- **Beta 標記**：`v001` 首版依 `publishing.md` 於頁首顯示低調 `v001 · Beta by TaiOne`（`version.js` 維持 `'v001'` 不寫入 Beta）。轉正前須補齊完整 18 語系遊戲文案並通過 5 角色黑盒假人驗貨（Persona QA）。
- **語系**：完整 `zh-TW` 與 `en` 遊戲介面（`game-i18n.js`），18 語系系統殼（`locales.js`）與 `tools/directory-names.json`。
- **純靜態離線**：零外部執行期 CDN、純 WebAudio 即時合成音效（嚴禁無聲音訊防休眠），含 `offline.html` 與 Service Worker。
- **分享按鈕（R053）**：屬互動遊戲類型，分享按鈕置於主頁（設定頁）與結算頁。

## 常用指令

```powershell
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/smoke.mjs
node tools/preview.mjs
```
