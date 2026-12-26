const { app, request, registerUser } = require('./setup');
const { sign } = require('../src/utils/ecpayCheckMacValue');
const db = require('../src/database');
const shipping = require('../src/utils/shipping');

it('綠界 AIO 官方 SHA256 向量', () => {
  const fields = { MerchantID: '3002607', MerchantTradeNo: 'Test1234567890',
    MerchantTradeDate: '2025/01/01 12:00:00', PaymentType: 'aio', TotalAmount: '100',
    TradeDesc: '測試', ItemName: '測試商品', ReturnURL: 'https://example.com/notify',
    ChoosePayment: 'ALL', EncryptType: '1' };
  expect(sign(fields, 'pwFHCqoQZGmho4w6', 'EkRm7iFT261dpevs'))
    .toBe('291CBA324D31FB5A4BBBFDF2CFE5D32598524753AFD4959C3BF590C5B2F57FB2');
});
it('運費邊界', () => expect([0,499,500,1680].map(shipping)).toEqual([0,150,0,0]));

describe('綠界付款', () => {
  let path, headers, fields;
  beforeEach(async () => {
    for (const [k,v] of Object.entries({ ECPAY_ENV:'staging', ECPAY_HASH_IV:'iv',
      ECPAY_HASH_KEY:'key', ECPAY_MERCHANT_ID:'3002607', BASE_URL:'http://localhost:3001' })) vi.stubEnv(k,v);
    const { token, user } = await registerUser();
    headers = { Authorization: 'Bearer ' + token };
    const id = crypto.randomUUID();
    db.prepare("INSERT INTO orders(id,order_no,user_id,recipient_name,recipient_email,recipient_address,total_amount) VALUES(?,?,?,'Test','a@example.com','Test',649)").run(id,id,user.id);
    path = '/api/orders/' + id + '/payment';
    const res = await request(app).post(path).set(headers).send({ amount: 1 }).expect(200);
    const params = res.body.data.params;
    expect(params.TotalAmount).toBe('649');
    expect(params.MerchantTradeNo).toMatch(/^[a-zA-Z0-9]{20}$/);
    fields = { MerchantID: params.MerchantID, MerchantTradeNo: params.MerchantTradeNo,
      TradeAmt:'649', TradeStatus:'1', TradeNo:crypto.randomUUID(),
      PaymentDate:'2026/12/26 16:00:00', PaymentType:'Credit_CreditCard' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new URLSearchParams({
      CheckMacValue:sign(fields), ...fields
    }))));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const check = () => request(app).post(path + '/verify').set(headers);
  it('本人限定，拒絕重複建單', async () => {
    await request(app).post(path).expect(401);
    await request(app).post(path).set(headers).expect(409);
    await request(app).post(path + '/verify').set('Authorization','Bearer '+(await registerUser()).token).expect(404);
  });
  it.each([['1','paid'],['0','pending'],['10200095','failed']])('狀態 %s，重複查詢不重送', async (code,status) => {
    fields.TradeStatus = code;
    const results = await Promise.all([check(),check()]);
    expect(results[0].status).toBe(200);
    expect((await check()).body.data.status).toBe(status);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each(['TradeAmt','MerchantID','MerchantTradeNo','CheckMacValue','PaymentDate'])('錯誤 %s 不入帳', async key => {
    fields[key] = 'wrong';
    await check().expect(502);
    expect((await check()).body.data.status).toBe('pending');
  });
  it('排程讀取已到期交易，驗證後停止補查', async () => {
    const id = path.split('/')[3];
    db.prepare('UPDATE payment_transactions SET next_check_at=0 WHERE order_id=?').run(id);
    vi.useFakeTimers();
    const timer = require('../src/services/paymentVerificationService').start();
    try {
      await vi.advanceTimersByTimeAsync(30000);
      expect(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status).toBe('paid');
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      clearInterval(timer);
      vi.useRealTimers();
    }
  });
  it('網路失敗保持待付款', async () => {
    fetch.mockRejectedValueOnce(new Error('timeout'));
    await check().expect(502);
    expect((await check()).body.data.status).toBe('pending');
  });
});
