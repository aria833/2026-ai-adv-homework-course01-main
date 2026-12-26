# 花漾生活 Flower Life

這個花卉商店示範從匿名選購、會員結帳、綠界測試付款到管理員查單的流程。前台和後台都由同一個 Express 應用程式提供。用瀏覽器可操作完整介面，也能直接呼叫 /api 下的 JSON 端點。專案套件名為 backend-project，標記為 private，版本 1.0.0。

**首次體驗建議先註冊再加入商品。** 訪客與會員的購物車分開儲存。結帳會真的扣除本機庫存，付款限綠界 staging，請勿使用真卡。請使用示範收件資料。

## 技術棧與前置條件

以下版本取自 package-lock.json，Vue 由版型遠端載入。建議使用 Node.js 24 系列與隨附的 npm，本次驗證使用 v24.16.0。Vitest 的 engines 為 ^22.12.0、^24.0.0 或 >=26.0.0，選版還需符合 better-sqlite3 的原生模組支援範圍。

|層次|元件|開發時的影響|
|---|---|---|
|HTTP|Express 4.22.3、cors 2.8.6、dotenv 16.6.1|同源相對路徑即可運作，另接前端時核對 FRONTEND_URL|
|頁面|EJS 5.0.2、Vue 3 全域正式版|伺服器組版，瀏覽器抓資料。無需另開 5173 或啟動 SPA 建置器|
|樣式|Tailwind CSS 與 CLI 4.3.5|從 input.css 和模板中的類別產生 output.css|
|資料|better-sqlite3 12.11.1、uuid 11.1.1|本機檔案與 UUID v4，不必另裝資料庫服務|
|身分|bcrypt 6.0.0、jsonwebtoken 9.0.3|密碼雜湊、七天 JWT，訪客以自訂標頭辨識|
|金流|綠界 AIO 測試站、Node.js 內建 crypto 和 fetch|瀏覽器送出信用卡付款表單，本機伺服器向 QueryTradeInfo/V5 查款，不需公開入站網址|
|規格|swagger-jsdoc 6.3.0|產出 OpenAPI 3.0.3 JSON，未掛載 Swagger UI|
|驗證|Vitest 5.1.2、Supertest 7.3.2|直接載入 app，使用真正的 SQLite|

需要可寫入的專案目錄與網路以安裝 npm 相依套件。瀏覽器需支援 localStorage、fetch、crypto.randomUUID，建議使用 localhost 或 HTTPS。互動依賴 unpkg 上的 Vue，Google Fonts 與 Unsplash 分別提供字型與圖片。

## 快速開始

**從舊版升級**　先備份 SQLite。載入 app 時會建立交易表並補上訂單運費和付款時間，既有訂單保留原金額。若已有 .env，以下初始化指令會保留原檔。請先對照[環境變數表](DEVELOPMENT.md#環境變數)，補齊 BASE_URL、ECPAY_ENV=staging、ECPAY_MERCHANT_ID、ECPAY_HASH_KEY 和 ECPAY_HASH_IV。缺少必要設定時伺服器不會監聽。

付款時瀏覽器與後端都需要連外。請全程使用同一個來源，localhost 和 127.0.0.1 的 localStorage 各自獨立，混用會讓返回商店的頁面找不到登入憑證。

在專案根目錄開啟 macOS 或 Linux 終端。下列指令只在缺少 .env 時建立設定，沿用範例的本機管理員，並替換示範 JWT 密鑰。已有 .env 時請自行確認 JWT_SECRET 已設定且不使用範例佔位值。

```sh
node --version
npm --version
npm ci
if [ ! -e .env ]; then
  node -e 'const fs=require("node:fs"); const secret=require("node:crypto").randomBytes(32).toString("hex"); fs.writeFileSync(".env",fs.readFileSync(".env.example","utf8").replace(/^JWT_SECRET=.*$/m,"JWT_SECRET="+secret),{flag:"wx",mode:0o600})'
fi
npm start
```

看到 Server running on port 3001 後保持該終端運作。首次匯入 app 會建立 database.sqlite、六張表、管理員和八筆商品。商品表已有任何資料就跳過整批商品種子。已存在同 Email 的帳戶會保留原密碼和角色。若有 PORT 覆寫，下列網址也要換埠。

在第二個終端驗證公開商品、空訪客車、受保護路由。第三個請求預期得到 HTTP 401。

```sh
base=http://localhost:3001
curl -fsS "$base/api/products?page=1&limit=2"
sid=$(node -p 'crypto.randomUUID()')
curl -fsS -H "X-Session-Id: $sid" "$base/api/cart"
curl -i "$base/api/auth/profile"
```

全新資料庫的第一個回應有兩筆商品，pagination.total 為 8、totalPages 為 4。第二個回應的 items 為空陣列、total 為 0。若想保留訪客身分，後續每次請求都使用同一個 sid。

### 瀏覽器驗收

1. 打開 [首頁](http://localhost:3001/)，點商品卡檢查單價與庫存。若只有靜態文案，先查看瀏覽器 Network 中 Vue 和 /api/products 的結果。
2. 到 [登入頁](http://localhost:3001/login) 切換註冊，輸入姓名、未使用的 Email 與至少六字元的密碼。成功後自動登入。回首頁加購，再到 [購物車](http://localhost:3001/cart) 調整數量。
3. 保持 BASE_URL 與瀏覽器來源完全相同。填好收件資料，低於 NT$500 時收 NT$150 運費，送出後進入綠界。
4. 依[官方測試資料](https://developers.ecpay.com.tw/2856/)選信用卡一次付清，輸入測試卡與測試持卡人資訊，完成驗證後點返回商店。後端查詢確認才顯示已付款。未確認請在我的訂單重開，10 分鐘後補查，不要重複下單。
5. 登出後使用本機種子帳戶登入。未修改範例且全新建庫時為 `admin@hexschool.com`、`12345678`。這是公開示範帳密，僅供隔離開發。到 [商品管理](http://localhost:3001/admin/products) 核對庫存，到 [訂單管理](http://localhost:3001/admin/orders) 篩選狀態並查看收件人。

## 常用指令

|指令|用途|預期結果|
|---|---|---|
|npm ci|按鎖檔重裝依賴，會重建 node_modules|準備原生模組及開發工具|
|npm start|串接 css:build 與 node server.js|建置失敗時不會啟動 HTTP|
|npm run dev:server|單獨啟動 Node|適合已建置 CSS 的專案，後端變更須重啟|
|npm run dev:css|監看樣式|與 dev:server 分兩個終端執行|
|npm run css:build|一次壓縮建置|寫入 public/css/output.css|
|npm run openapi|從根目錄掃描註解|產生 openapi.json，伺服器埠設定不會改寫其中的 servers|
|npm test|執行 vitest run|會改寫工作目錄對應的資料庫，先讀 [隔離指引](TESTING.md)|

按 Ctrl+C 停止各程序。重啟後資料仍存在。若找不到原生 binding，核對 Node 版號及 CPU 架構，於目標環境重新 npm ci，檢查安裝日誌中的原生編譯或腳本限制。遇到 JWT_SECRET 錯誤，從根目錄重啟並檢查環境變數。遇到 EADDRINUSE 可改用 `PORT=3002 BASE_URL=http://localhost:3002 npm run dev:server` 並調整用戶端網址。

## 文件索引

|文件|適合查詢的問題|
|---|---|
|[Codex CLI](../AGENTS.md) 與 [Claude Code](../CLAUDE.md)|兩個入口共用哪些工作流程、指令和關鍵規則？|
|[架構](ARCHITECTURE.md)|請求經過哪些模組，資料表如何關聯，哪些欄位取自 JWT？|
|[功能](FEATURES.md)|20 個操作各需要什麼參數，為何收到 400、401、403、404 或 409？|
|[開發](DEVELOPMENT.md)|如何擴充路由、模板、schema、環境變數與規格？|
|[測試](TESTING.md)|如何隔離 SQLite，哪些案例不能單獨執行？|
|[更新日誌](CHANGELOG.md)|本次記錄了哪些行為，哪些限制仍存在？|
|[綠界驗收紀錄](plans/archive/2026-12-26-ecpay-payment.md)|測試卡付款、回站查款及後台核對驗收了哪些項目？|
|[開發計畫](plans/) 與 [已完成計畫](plans/archive/)|正在規劃的功能與已驗收的設計依據放在哪裡？|
