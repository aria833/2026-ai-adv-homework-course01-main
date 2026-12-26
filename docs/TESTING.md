# 測試規範與指南

現有 7 個測試檔、45 個案例，走 Vitest → Supertest → Express → SQLite。測試沒有 mock JWT、bcrypt 或資料庫，也不需要先啟動固定埠的伺服器。它們驗證 API，沒有在瀏覽器執行 Vue。以下以乾淨資料庫為基準。

## 先隔離資料

**直接 npm test 會寫入根目錄的 database.sqlite。** 測試新增帳戶、會員車和訂單，至少兩次建單扣庫存，沒有全域清理或還原。NODE_ENV=test 只影響管理員種子雜湊參數。請從已完成 npm ci 的專案根目錄執行以下整段，在暫存目錄建立獨立應用副本。

```sh
(
  set -eu
  work=$(mktemp -d)
  echo "測試副本 $work"
  cp -R src tests views public *.js package*.json "$work/"
  ln -s "$PWD/node_modules" "$work/node_modules"
  cd "$work"
  export JWT_SECRET="$(node -p 'crypto.randomBytes(32).toString("hex")')"
  export ADMIN_EMAIL=admin@hexschool.com ADMIN_PASSWORD=12345678
  npm test -- --reporter=verbose
)
```

這段不複製 .env、SQLite 或其 WAL 檔案。僅共用已安裝的 node_modules，src 必須是實際副本，因為 db 路徑按原始碼所在位置計算。括號結束後工作目錄與環境還原，副本保留供排錯。重新執行整段即可換新資料庫。避免在副本內重裝共用相依套件。

以下指令可替換上方最後一行。執行獨立檔案時仍需提供 JWT_SECRET 及對應的管理員種子。

|指令|用途|
|---|---|
|npm test|一次執行全部檔案，無持續監看|
|npm test -- tests/cart.test.js|只跑購物車檔案，保留內部順序|
|npm test -- tests/auth.test.js tests/orders.test.js|縮小到帳戶和訂單群組|
|npm test -- tests/products.test.js -t 'should support pagination'|只跑不依賴前一個案例的分頁測試|
|npm test -- --reporter=verbose|查看每個案例與實際執行順序|

## 排程與資料依賴

vitest.config.js 設 globals:true、fileParallelism:false、hookTimeout:10000。10 秒限制適用於 hook。sequence.files 僅列出前六個檔案，payment.test.js 由 Vitest 自動探索。關閉跨檔平行不能保證表列順序。各檔需自行準備資料。同檔現有案例共用變數，請勿任意洗牌或改成 concurrent。

|tests/ 檔案|數量|前置條件與依賴鏈|主要斷言|
|---|---:|---|---|
|auth.test.js|6|首例以時間建立 registeredEmail 與 userToken，重複註冊及有效 profile 依賴它。登入兩例另用固定管理員|201 帳戶與 user 角色、409、正確及錯誤密碼、profile 200 與缺 token 401|
|products.test.js|4|列表首例保存 productId 給詳情。分頁與不存在案例可獨立跑|列表非空、page=1 和 limit=2、單品 id/name/price/stock、404|
|cart.test.js|6|beforeAll 取第一件商品，同一 session 新增 → 查詢 → 改 3 → 刪除後再查。會員另註冊|訪客 CRUD、刪後空陣列、會員加 2 件、不存在商品 404|
|orders.test.js|6|beforeAll 註冊、取第一件、加 1 件。首例存 orderId 並清車，下一例依賴空車，列表與詳情依賴成功建單|201 pending 與 items、空車 400、未授權 401、列表、本人詳情及不存在 404|
|adminProducts.test.js|6|beforeAll 登入管理員。新增保存 createdProductId，更新改名與價格，刪除後查公開單品|管理列表、201 新增、200 修改與刪除、刪後 404、一般會員 403、缺 token 401|
|adminOrders.test.js|4|beforeAll 取得管理員，另註冊會員、加購並建單，保存 orderId|跨會員列表、pending 篩選、含 user 與 items 的詳情、一般會員 403|
|payment.test.js|13|兩例驗證簽章向量與運費。其餘案例逐次註冊、直接寫入金額 649 的訂單並請求付款表單，以 fetch 替身回傳交易結果|權限、重複建立、三種狀態、五種無效欄位、排程、網路異常|

### tests/setup.js 的輔助函式

- app 是 require('../app') 的結果。匯入當下讀取環境、建立資料庫和路由，晚到 beforeAll 才改管理員設定可能來不及。
- request 是 Supertest 函式，以 request(app).get(path) 建立請求。用 .set('Authorization', 'Bearer ' + token) 或 .set('X-Session-Id', sid) 傳身分，.send(object) 傳 JSON，await 後讀 res.status 及 res.body。
- getAdminToken() 對 /api/auth/login POST 固定示範帳密，回 token 字串。它沒有從環境動態取得帳密，也不先 assert 登入成功。若出現讀取 null.token，先檢查登入 HTTP 回應及種子。
- registerUser(overrides = {}) 建立時間與隨機字串組成的唯一 Email，預設密碼 password123、姓名「測試使用者」。可覆寫 email、password、name，回 { token, user }。空字串因使用 || 被預設值取代。測缺欄位、弱密碼或重複 Email 應直接呼叫端點。

## 撰寫新測試

1. 先找出要驗證的輸入、身分、HTTP、error 與副作用。沿用領域檔，新增領域用 tests/<domain>.test.js，引入 ./setup。若要更新設定中的檔案清單，同時驗證 Vitest 實際探索結果。
2. 每個新案例自行建立前置狀態，或在 beforeEach 建立。需要特定庫存時用管理 API 建立專用商品。單純測加購可從公開列表找有足夠庫存的商品。先 assert 每個準備請求，再取 id，失敗訊息會指向最早出錯的位置。
3. 同時驗證狀態、data、error 與關鍵欄位。對跨帳戶請求，確認回應不帶別人的資料。對失敗寫入，再查一次確認原狀。對時間與 UUID 驗格式或關聯，不綁死每次生成的值。
4. 先跑完整目標檔，再用全新副本跑所有測試。若變更前端，補做下方人工檢查。記錄新增數量、重現步驟與既有測試未涵蓋的風險。

### 可獨立執行的新增案例

將下段存成 tests/cartOwnership.test.js 再執行隔離流程。它驗證同品累加、無效 Bearer 不降級、不同訪客不能改量，以及失敗後資料未變。這是文件示例，未計入既有 45 例。

```js
const { randomUUID } = require('node:crypto');
const { app, request } = require('./setup');

describe('Cart ownership', () => {
  it('同商品累加，拒絕無效 JWT 與其他訪客改量', async () => {
    const sid = randomUUID();
    const list = await request(app).get('/api/products?limit=100').expect(200);
    const product = list.body.data.products.find(p => p.stock >= 2);
    expect(product).toBeDefined();

    const add = () => request(app).post('/api/cart')
      .set('X-Session-Id', sid).send({ productId: product.id });
    const first = await add().expect(200);
    expect(first.body.data.quantity).toBe(1);
    const id = first.body.data.id;
    const second = await add().expect(200);
    expect(second.body.data).toMatchObject({ id, quantity: 2 });

    const bad = await request(app).get('/api/cart')
      .set('X-Session-Id', sid).set('Authorization', 'Bearer invalid')
      .expect(401);
    expect(bad.body).toMatchObject({ data: null, error: 'UNAUTHORIZED' });

    const foreign = await request(app).patch('/api/cart/' + id)
      .set('X-Session-Id', randomUUID()).send({ quantity: 1 }).expect(404);
    expect(foreign.body).toMatchObject({ data: null, error: 'NOT_FOUND' });

    const own = await request(app).get('/api/cart')
      .set('X-Session-Id', sid).expect(200);
    expect(own.body.error).toBeNull();
    expect(own.body.data.items).toHaveLength(1);
    expect(own.body.data.total).toBe(product.price * 2);
    await request(app).delete('/api/cart/' + id)
      .set('X-Session-Id', sid).expect(200);
  });
});
```

## 優先補測與人工驗收

|場景|準備與操作|應驗證的結果|
|---|---|---|
|兩種身分同時存在|訪客加購後以會員 JWT 和同一 sid 查詢，再移除 JWT|會員車獨立，訪客資料仍在|
|價格與庫存變動|加購後管理員改價或降低庫存，再結帳|以現價計算，缺貨回 STOCK_INSUFFICIENT 且車未清|
|交易回滾|在可拋棄的副本建立兩項商品，以測試用 SQLite trigger 讓第二筆扣庫存拋錯|主檔、明細、兩筆庫存與車項均恢復。單測缺貨只會走交易前檢查|
|付款|使用官方測試卡，返回後重整並查後台|核對 paid、交易編號及含運總額。只有有效查款回應可入帳|
|刪商品|分別準備 pending 引用、只剩車項引用及只有已付款快照|依序為 409、外鍵例外 500、可刪且舊訂單仍讀到快照|
|後台篩選|混合三種狀態，再測未知字串、超頁和 limit=0|有效狀態下 total 與資料一致，未知值列全部，超頁空列，0 回到 10|
|瀏覽器|註冊、登入、切頁、重整、刪車、窄螢幕查看後台彈窗|確認 Vue 掛載、徽章、通知、按鈕鎖定、錯誤提示、權限導向|
|運費邊界|單價 499 和 500 各自單件結帳|入庫與綠界分別為 649、500|

## 常見陷阱

- 只用 -t 執行「取得訂單詳情」會漏掉建立 orderId 的前例。beforeAll 已執行仍可能拿到 undefined。先跑整個檔案。
- 種子只在商品表空時建立。第一筆按 created_at 排序，未必是某個花名，庫存也可能不足 3。重複使用資料庫可能讓原本通過的案例失敗。
- 部分現有斷言只驗證 error 非空，或只在迴圈內驗狀態。空陣列也會通過迴圈。新增案例先檢查數量及目標 id，再核對精確錯誤碼。
- Vitest 顯示 ESM 設定檔的未來相容性警告時，另看 Test Files、Tests 與退出碼。原生模組載入失敗則先核對 Node 與 npm ci 安裝環境。
- Supertest 拿到管理頁 HTML 200 不代表有管理權限。權限應直接測 /api/admin/...。靜態資源、CDN、localStorage、瀏覽器導向及 Vue 互動需另驗。

## 綠界付款回歸

在隔離流程中將最後一行替換為 `npm test -- tests/payment.test.js` 即可單跑。測試透過 vi.stubEnv 注入設定，查款不連外。排程案例將 next_check_at 改為到期，用假計時器推進 30 秒並驗證只呼叫一次 fetch。新增案例應在 finally 清除 interval 並還原計時器。直接寫入訂單的案例無法驗證結帳計價，仍需從購物車驗收。

1. 依 [README](README.md) 在可拋棄的副本啟動 server.js。註冊、加購並記下庫存與總額。瀏覽器和 BASE_URL 使用同一來源。
2. 使用測試卡完成信用卡 3D 驗證。返回商店後在 Network 核對 POST /api/orders/:id/payment/verify 與 data.status。HTTP 200 仍可能是 pending。
3. 重新整理並用管理員開啟同筆訂單，核對 paid、paid_at、交易編號、含運總額及只扣一次的庫存。測試站驗收紀錄見[已歸檔計畫](plans/archive/2026-12-26-ecpay-payment.md)。
4. 另測未返回情境。完成付款後關閉付款頁，保持服務運作，等到 next_check_at 後觀察 check_count 及交易狀態。重啟續查、上游 403 暫停與查詢上限仍需另驗，既有假計時器案例未涵蓋這些分支。
