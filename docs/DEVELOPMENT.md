# 開發規範與變更流程

本文件依現有程式整理慣例。新增功能的步驟、檢查表與計畫格式供後續開發採用。package.json 沒有 lint、format、migration 或歸檔腳本。編輯前先從 [功能契約](FEATURES.md) 找出相依的呼叫端，再對照 [資料表](ARCHITECTURE.md)。

## 開發前與交付前

1. 先核對 [功能現況](FEATURES.md)、[進行中計畫](plans/) 和 [已完成計畫](plans/archive/)。確認是修正既有行為或新增能力，找出對應頁面、API 和資料來源。
2. 依 [架構文件](ARCHITECTURE.md) 追蹤呼叫端。新增功能先按下方歸檔流程建立計畫，列出驗收條件。修改既有程式時保留無關程式碼與使用者變更。
3. 撰寫或執行測試前讀 [測試指南](TESTING.md)。驗證成功、權限、輸入錯誤及資料副作用，記錄未能驗證的項目。
4. 完成後同步功能狀態與更新日誌。改動路由、資料表或資料流時更新架構文件。安裝與啟動變動寫入 README，測試變動寫入 TESTING。只調整受影響段落。

根目錄 AGENTS.md 集中維護共用指令與關鍵規則，CLAUDE.md 引用該入口。兩者各限 100 行。docs/ 下每份文件與計畫各限 500 行。接近上限時按主題拆分，保留原章節摘要及相對連結，同步更新文件索引。

## 模組系統與執行環境

- 後端 .js 沒有設定 package type，現有 app、Router、資料庫、Swagger 設定與測試 helper 使用 CommonJS。用 require 引入，module.exports 匯出單一 Router、函式、app 或命名物件。路由模組只匯出 Router，不自行 listen。載入 database 即執行初始化，需在此之前準備環境變數。
- vitest.config.js 使用 ESM 的 import、export default，測試本體透過全域 describe、it、expect 和 require('./setup') 執行。當前可執行但出現 Vite native loader 相容性警告。日後調整設定檔副檔名時一起驗證測試探索。直接把整個套件改成 type:module 會影響所有 require。
- 瀏覽器腳本是傳統 script，透過同頁全域識別字使用 Vue、Auth、apiFetch、Notification。各頁都有頂層 Vue 解構及 #app 掛載，每個 layout 只載入對應的一支頁面腳本。無需打包 Vue 單檔元件。
- 沿用兩格縮排、單引號、分號與 const 優先的寫法。後端多為同步 handler，前端用 async/await、try/catch/finally 管理 loading 或 submitting。新增非同步 Express 4 路由時要將拒絕的 Promise 錯誤傳入 next(err)。

## 變數與函式風格

|情境|新程式碼的寫法|維護既有程式時的注意事項|
|---|---|---|
|固定綁定|使用 `const`，包括物件、陣列與 Vue 的 `ref`|修改屬性或 `.value` 不需重新指定變數|
|重新賦值|使用 `let`，將宣告放在使用它的最小區塊|例如依篩選條件追加查詢字串|
|既有 `var`|新增區塊優先使用 `const` 或 `let`|前台徽章、購物車和管理訂單仍有 `var`。它使用函式作用域，修改時先確認跨區塊引用，避免整檔機械替換|
|具名操作|用 `function validate()`、`async function submitOrder()` 等宣告|服務、中介層與 Vue setup 內重用的操作取具體動詞名稱|
|回呼函式|後端路由及測試沿用箭頭函式，Vue 生命週期與 computed 沿用鄰近的 `function ()` 寫法|需要動態 `this` 的物件方法保留方法語法，例如 Auth.getToken 依賴 this.TOKEN_KEY|

## 繁體中文與介面用語

- 文件、計畫、新增的說明註解、按鈕、通知與 API 的 message 使用臺灣繁體中文。採用「專案、檔案、資料庫、欄位、伺服器、登入、購物車、結帳」等既有用語。程式識別字、HTTP 標頭、外部 API 欄位和錯誤碼保留原文。
- 訂單狀態沿用「待付款」「已付款」「付款失敗」。尚未取得可信結果時顯示「付款確認中」。買家指帳戶持有人，收件人取自訂單快照。金額以 NT$ 顯示，區分商品小計、運費與含運總額。
- 錯誤提示說明發生的問題及可執行的下一步，例如「暫時無法確認付款，請稍後查詢」。不得把網路中斷描述為付款失敗，或提示使用者立即重複下單。

## 錯誤處理模式

|位置|應採取的處理|
|---|---|
|API 預期錯誤|使用 `return res.status(...).json({ data: null, error, message })` 結束請求。沿用 [錯誤碼表](FEATURES.md#共用契約)，呼叫端依狀態碼與 error 判斷。刪除成功也可能回 data 為 null。|
|Express 4 非預期錯誤|同步拋錯交全域 errorHandler。非同步 handler 捕捉後呼叫 `next(err)`，不再送第二次回應。避免在回應或日誌輸出金鑰、JWT、完整收件資訊及 SQL 細節。|
|資料庫交易|需要回滾的例外應拋出交易 callback，於外層轉為適當回應。外部網路請求不得放進同步交易。|
|瀏覽器 apiFetch|401 會清除登入資料、導向登入頁並回傳 undefined，先檢查結果再讀 data。其他非成功 HTTP 回應會拋出含 status 與 data 的物件，使用 `err?.data?.message` 配合繁中備援訊息處理網路錯誤。|
|Vue 表單|送出前檢查重複點擊，等待時停用按鈕。留在原頁時在 finally 還原狀態。若已提交付款表單並等待轉頁，維持鎖定以免再次送單。|

## 命名規則對照

|項目|慣例|實例與整合注意事項|
|---|---|---|
|Router 檔案|lowerCamelCase + Routes.js|adminOrderRoutes.js 對應複數路徑 /api/admin/orders|
|服務與工具|服務名稱加 Service.js，工具依用途命名|ecpayService.js 封裝通訊，shipping.js 計算運費|
|中介層|職責 + Middleware.js|authMiddleware.js 與同名函式，例外處理沿用 errorHandler.js|
|測試|領域名.test.js|adminProducts.test.js，setup.js 只提供 helper|
|前台模板及腳本|小寫 kebab-case 同主檔名|product-detail.ejs 搭配 product-detail.js|
|後台模板及腳本|模板放 admin/，腳本加 admin- 前綴|admin/orders.ejs 搭配 admin-orders.js|
|JS 變數與函式|lowerCamelCase|userId、getOwnerCondition、loadProducts、handleSave|
|環境及錯誤碼|大寫 snake_case|JWT_SECRET、STOCK_INSUFFICIENT|
|資料表與欄位|複數表名、snake_case|order_items.product_price、users.password_hash|
|路徑變數|Express 用 :，OpenAPI 用大括號|:itemId 對應 {itemId}，代表 cart_items.id|
|請求 body|購物車及收件資訊用 camelCase|productId → product_id、recipientName → recipient_name|
|回應|保留 SQL 欄名，分頁另用 camelCase|order_no、total_amount、pagination.totalPages|
|例外欄位|商品表單沿用 image_url|改成 imageUrl 會使 POST 寫 null、PUT 保留原值|
|DOM 與 dataset|HTML 用連字號，JS 映射 camelCase|data-order-id → dataset.orderId|
|CSS|品牌變數集中於 @theme|--color-rose-primary 對應 bg-rose-primary|

## 環境變數

從專案根目錄啟動。dotenv 在 app.js 頂端載入，目前未指定 override。以下「預設」指沒有外部設定時的程式行為。範例檔的值可能不同。實際密鑰留在本機，請勿貼入測試輸出或計畫。

|變數|讀取處及用途|必要性|預設或範例差異|
|---|---|---|---|
|JWT_SECRET|server 啟動檢查、authRoutes 簽署、authMiddleware 和 dualAuth 驗證|直接啟動及 JWT 流程必需|無，樣本只是佔位值。更換後舊 token 驗證失敗|
|PORT|server.js 監聽埠|選填|3001，樣本未列，Swagger URL 不隨之改變|
|FRONTEND_URL|app.js cors 的 origin|選填|http://localhost:3001，範例則為 http://localhost:5173|
|ADMIN_EMAIL|seedAdminUser 查找與建立管理員|選填|admin@hexschool.com，測試固定使用該帳號|
|ADMIN_PASSWORD|首次建立管理員的明文輸入|選填|12345678，測試固定使用該值，改設定不會重設既有雜湊|
|NODE_ENV|只在管理員 seed 決定傳給 bcrypt 的參數|選填|等於 test 時傳 1，其餘傳 10。一般註冊固定傳 10|
|BASE_URL|付款返回來源，限 localhost 或 127.0.0.1|必填|無程式預設，樣本 http://localhost:3001|
|ECPAY_MERCHANT_ID|綠界測試商店識別|必填|無程式預設|
|ECPAY_HASH_KEY|綠界測試金流設定|必填|無程式預設|
|ECPAY_HASH_IV|綠界測試金流設定|必填|無程式預設|
|ECPAY_ENV|綠界測試金流環境|必填|無程式預設，僅接受 staging|

沒有 DB_PATH 或測試專用資料庫切換。只改 NODE_ENV、PORT 或 shell 目前目錄都不會改變 src/database.js 以 __dirname 計算的資料檔位置。測試請用 [副本流程](TESTING.md)。

## 維護綠界測試付款

- 直接啟動 server.js 才會呼叫金流設定檢查及啟動補查。BASE_URL 僅接受 HTTP 或 HTTPS 的 localhost、127.0.0.1，可含埠號及結尾斜線。FRONTEND_URL 只影響 CORS，不能取代 BASE_URL。環境檢查確認欄位有值，無法保證特店與金鑰配對正確。
- 修改付款流程前，先區分 orders.id（站內路徑）、order_no（顯示）、merchant_trade_no（送綠界及查款）與 ecpay_trade_no（綠界回傳）。後兩者分別映射 MerchantTradeNo 和 TradeNo。不要拿含連字號的顯示單號代替交易識別。
- 表單與查款共用 ecpayService.js 和 ecpayCheckMacValue.js。金鑰只在伺服器使用，勿記錄完整表單或簽章原文。每次查詢重新產生 Unix 秒級 TimeStamp，排程欄位則存毫秒。交易時間使用台灣時間，paid_at 轉存 UTC。
- 調整付款判定時，同步檢查手動查款與背景補查共用的 verify。保留先取得查詢資格、交易外連線、再以 SQLite 交易更新兩張表的順序。核對訂單仍為 pending 且金額未變，不能再扣一次庫存。
- 修改運費時同步核對 shipping.js、購物車與結帳模板。兩頁自行計算顯示值。送往綠界的金額取自已保存的訂單，舊單不能套用新費率重算。

## 新增 API

1. 先在計畫定義呼叫者、HTTP 方法、完整路徑、查詢預設值、請求型別、成功投影與錯誤碼。逐一區分訪客、本人、其他會員和管理員。確認需要的欄位目前在資料庫、JWT 還是頁面中。
2. 優先在同領域 Router 加相對路徑。新領域在 src/routes/ 引入 express、db 及必要中介層，以 express.Router() 建立並匯出。於 app.js 中的 API 區掛載完整前綴。固定路徑如 /summary 應排在可能匹配它的 /:id 之前。
3. 在 SQL 前區分缺省、null、空字串、0。庫存 0 是合法值，不能用真值判斷取代檢查。以 req.user.userId 限定本人資源，權限欄位不從 body 讀取。以 ? 綁定值，動態欄名只能從程式固定清單選擇。
4. db.prepare(sql).get() 取一列，.all() 取集合，.run() 寫入。對 users 明列公開欄位。對多表操作先寫出失敗時必須還原的狀態，再把相依寫入放進 db.transaction，記得呼叫回傳的函式。
5. 以 res.status(...).json({ data, error, message }) 回應。錯誤分支 return，避免重複送出。新代碼要在 FEATURES 和測試明確描述。檢查前端 apiFetch 對 401 的導向，避免依賴該分支回傳 JSON。
6. 在 handler 上方加 @swagger，執行 npm run openapi，核對完整路徑、授權、required、範例及 HTTP 狀態。最後在隔離副本驗證成功、未授權、越權、無資料與資料庫副作用。

## 新增 middleware

全站前置資料放在 app.js 的解析器之後、Router 之前。只適用整組路由時用 router.use，單一端點則放 handler 前。管理端順序為 router.use(authMiddleware, adminMiddleware)。自訂檢查若依賴 req.user，要排在 authMiddleware 之後。以下示範現有管理員檢查的函式契約。

```js
/**
 * 依前一層建立的 req.user.role 限制管理操作。
 * @param {import('express').Request & {user?: {role: string}}} req 已驗證的請求
 * @param {import('express').Response} res JSON 回應
 * @param {import('express').NextFunction} next 交給下一層
 * @returns {void|import('express').Response} 拒絕時送出 403
 */
function adminMiddleware(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      data: null, error: 'FORBIDDEN', message: '權限不足'
    });
  }
  next();
}
module.exports = adminMiddleware;
```

每條路徑只選擇送出回應或呼叫 next 一次。異常交 next(err)。錯誤處理器保留四個參數，即使最後的 _next 未用到。測試同時涵蓋前一層回 401、角色不符回 403、正確角色放行及下游錯誤。調整 JWT 時檢查 cartRoutes 內獨立的 dualAuth，勿讓無效 Bearer 改用訪客身分。

## JSDoc 與 OpenAPI

一般函式以 /** 開頭，第一段說明目的、前置條件或副作用，再用 @param、@returns，會主動拋錯時加 @throws。上例為建議補充的型別格式。現有 tests/setup.js 以簡短說明為主。路由文件使用 swagger-jsdoc 擷取的 @swagger YAML，縮排決定層級。以下用 profile 示範精簡結構，修改既有註解即可，勿建立重複操作。

```js
/**
 * @swagger
 * /api/auth/profile:
 *   get:
 *     tags: [Auth]
 *     summary: 取得登入者資料
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: 取得公開帳戶欄位
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     id: { type: string, format: uuid }
 *                     email: { type: string, format: email }
 *                     name: { type: string }
 *                     role: { type: string, enum: [user, admin] }
 *                     created_at: { type: string }
 *                 error: { type: string, nullable: true }
 *                 message: { type: string }
 *       '401':
 *         description: 缺少或無效的 JWT
 *       '404':
 *         description: 查無帳戶
 */
```

路徑參數在 parameters 宣告 in: path 和 required: true。選填查詢用 in: query，default、minimum、maximum 放在 schema。requestBody.required 表示整個 body 是否必需，欄位必填清單放在 content.application/json.schema.required。購物車 security 分成兩個陣列項目 bearerAuth 與 sessionId，表達擇一，另用描述補上 Bearer 優先規則。產出 JSON 不會自動比對 handler，尤其要檢查 quantity 預設值。

## 新增資料表或欄位

1. 在 src/database.js 的 initializeDatabase 規劃表名、主鍵、可空性、CHECK、UNIQUE、外鍵與刪除行為。時間沿用 datetime('now')，若欄位要隨更新變動，明確列出各條 UPDATE。先決定歷史欄位是否應保存快照。
2. 更新全新建庫的 DDL。既有庫需另寫升級步驟，例如以 PRAGMA table_info(products) 判斷欄位後再 ALTER TABLE。先在一致的備份副本驗證資料回填與重跑。單改 CREATE TABLE IF NOT EXISTS 不會套用到既有表。
3. 若加必填欄位，同步檢查 seed、管理員新增、會員建立、測試 fixture 及歷史列的預設值。新增唯一約束前先檢查重複資料。外鍵啟用下需先建立父列，再建立子列。
4. 依順序驗證空庫、已有資料的副本、再啟動一次、刻意讓多步驟寫入失敗。比對列數、金額、庫存與 PRAGMA foreign_key_check，記錄回復方式。不要在同步 transaction callback 中 await 外部請求。
5. 更新架構欄位表與前端讀取。對 SELECT * 的回應特別檢查新增欄位是否可公開。若涉及金額，同時核對 cart.ejs、checkout.ejs、orderRoutes.js、訂單詳情與管理端。

## 新增頁面與驗收

在 pageRoutes.js 選 renderFront 或 renderAdmin，傳 title、pageScript，後台另傳 currentPath。建立對應 EJS 與 public/js/pages/ 腳本。動態識別值透過跳脫的 data-* 屬性傳入，使用者文字以 Vue 插值或 textContent 顯示。保持完整 Tailwind 類別字串可供掃描。執行 npm run css:build 並驗證空資料、慢速載入、重複點擊、錯誤、未登入及不同角色。API 通過不代表 Vue 已掛載。

## 計畫歸檔流程

1. 計畫檔案命名格式：`YYYY-MM-DD-<feature-name>.md`
2. 計畫文件結構：User Story → Spec → Tasks
3. 功能完成後：移至 docs/plans/archive/
4. 更新 docs/FEATURES.md 和 docs/CHANGELOG.md

feature-name 採英文小寫連字號。開始時將檔案放在 docs/plans/。以下為格式示例，描述假設的改善，未列為已交付功能。

```markdown
# 購物車徽章同步

## User Story
身為購物者，我希望移除一列後頁首立即顯示剩餘品項數，便於核對購物車。

## Spec
以 items.length 為準。同品加量不增加列數。清空時隱藏徽章。
刪除失敗保持原值。驗收涵蓋訪客、會員與重新整理。

## Tasks
- [ ] 檢查 header-init、首頁、商品詳情及購物車的更新時機
- [ ] 驗證同品累加、跨品新增、刪除成功與失敗
- [ ] 記錄測試結果並同步功能文件
```

完工前逐項核對驗收條件，把執行指令、結果、尚有限制記在 Tasks。未完成項目保留在進行中目錄，或明確連到後續計畫。歸檔時保留原檔名，在 Bash 執行 `mv docs/plans/YYYY-MM-DD-<feature-name>.md docs/plans/archive/`（先替換日期和功能名）並修正相對連結，避免兩份內容分歧。FEATURES 描述目前可用行為，CHANGELOG 記錄日期、變更前後差異、驗證與歸檔連結。牽涉 schema、環境或測試順序時同步其餘文件。
