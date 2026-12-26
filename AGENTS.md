# AGENTS.md

## 專案概述

花漾生活 Flower Life（backend-project 1.0.0）是花卉電商教學專案。Node.js 與 Express 4 共用一個程序提供 EJS 頁面、靜態資源及 20 個 REST 操作。Vue 3 在各頁獨立掛載，Tailwind CSS 4 負責樣式。better-sqlite3 同步操作根目錄的 SQLite 檔案。

## 開工前

1. 修改程式前先讀 [開發規範](docs/DEVELOPMENT.md)，依專案慣例撰寫程式、繁體中文介面與文件。
2. 新增功能前，先查 [功能現況](docs/FEATURES.md) 和 [進行中計畫](docs/plans/)，再從 [架構與資料流](docs/ARCHITECTURE.md) 找到對應模組及呼叫端。
3. 撰寫或執行測試前先讀 [測試規範](docs/TESTING.md)，在隔離副本驗證資料庫操作。

## 常用指令

在含 package.json 的根目錄執行。建議 Node 24，首次安裝用 `npm ci`。啟動前先按 [快速開始](docs/README.md) 設定 JWT_SECRET、BASE_URL 與 ECPAY_*。

|指令|執行時機與副作用|
|---|---|
|npm start|先壓縮建置 CSS，成功才啟動 server.js，預設 3001|
|npm run dev:server|直接啟動，JS 改動後手動重啟後端，無自動重載|
|npm run dev:css|另一終端監看 Tailwind，持續覆寫 output.css|
|npm run css:build|單次重建樣式，修改 EJS 或動態 class 後檢查輸出|
|npm run openapi|掃描路由註解，覆寫根目錄 openapi.json|
|npm test|單次跑 Vitest，會新增使用者、建立訂單與扣庫存，優先使用 [隔離流程](docs/TESTING.md)|

## 關鍵規則

- 後端沿用 CommonJS。app.js 匯出 app 供 Supertest 使用，只有直接執行 server.js 才監聽。API 在頁面與 404 之前掛載，維持 data、error、message 三欄，修改契約時同步 OpenAPI 路由註解與消費該資料的 Vue 頁面。
- 後台依序驗證 authMiddleware、adminMiddleware。個人訂單以 req.user.userId 限定所有人。購物車收到 Bearer 格式但驗證失敗時直接回 401，禁止切回訪客。登入不合併訪客資料。
- 購物車取現價，下單保存商品快照。建立訂單、明細、扣庫存及清空會員車必須一起提交。綠界限 staging，只有 QueryTradeInfo 核對簽章、特店、交易和金額後才能入帳，失敗不回補。調整金額時一併核對兩個運費模板。
- 匯入 app 即可能建表和寫入種子。測試模式仍使用同一路徑。保留現有 .env、資料庫與 WAL 伴隨檔，不手改產出的 CSS。既有表不會因修改建表字串而升級。
- 功能開發使用 docs/plans/ 記錄計畫；完成後移至 docs/plans/archive/，同步功能表、更新日誌及受影響的測試。

## 詳細文件

本檔供 Codex CLI 與 [Claude Code](CLAUDE.md) 共用。兩份入口各限 100 行，延伸說明放入 docs/，每份文件及計畫限 500 行。依任務按需閱讀。

- `@docs/README.md` — [項目介紹與快速開始](docs/README.md)，含首次啟動及驗收。
- `@docs/ARCHITECTURE.md` — [架構、目錄結構、資料流](docs/ARCHITECTURE.md)，含授權與完整 schema。
- `@docs/DEVELOPMENT.md` — [開發規範、命名規則](docs/DEVELOPMENT.md)，含環境設定、文件註解和歸檔。
- `@docs/FEATURES.md` — [功能列表與完成狀態](docs/FEATURES.md)，含參數、回應與限制。
- `@docs/TESTING.md` — [測試規範與指南](docs/TESTING.md)，含套件依賴與回歸案例。
- `@docs/CHANGELOG.md` — [更新日誌](docs/CHANGELOG.md)，區分文件變更與既有實作。
