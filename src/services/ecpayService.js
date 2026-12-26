const { sign, valid } = require('../utils/ecpayCheckMacValue');
const gateway = 'https://payment-stage.ecpay.com.tw/Cashier/';

function config() {
  const { ECPAY_ENV, ECPAY_MERCHANT_ID, ECPAY_HASH_KEY, ECPAY_HASH_IV, BASE_URL } = process.env;
  if (ECPAY_ENV !== 'staging' || !ECPAY_MERCHANT_ID || !ECPAY_HASH_KEY || !ECPAY_HASH_IV ||
      !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(BASE_URL)) {
    throw new Error('請檢查 ECPAY_* 測試設定及本機 BASE_URL');
  }
  return { MerchantID: ECPAY_MERCHANT_ID, base: new URL(BASE_URL).origin };
}

function form(tx) {
  const { MerchantID, base } = config();
  const params = {
    MerchantID, MerchantTradeNo: tx.merchant_trade_no,
    MerchantTradeDate: tx.trade_date, PaymentType: 'aio',
    TotalAmount: String(tx.amount), TradeDesc: 'FlowerLife', ItemName: '花漾生活花藝訂單',
    ReturnURL: base + '/api/ecpay/notify',
    ClientBackURL: base + '/orders/' + tx.order_id + '?verify=1',
    ChoosePayment: 'Credit', EncryptType: '1'
  };
  params.CheckMacValue = sign(params);
  return { action: gateway + 'AioCheckOut/V5', method: 'POST', params };
}

async function query(tx) {
  const { MerchantID } = config();
  const fields = { MerchantID, MerchantTradeNo: tx.merchant_trade_no,
    TimeStamp: String(Math.floor(Date.now() / 1000)) };
  const body = new URLSearchParams({ ...fields, CheckMacValue: sign(fields) });
  const res = await fetch(gateway + 'QueryTradeInfo/V5', {
    method: 'POST', body, signal: AbortSignal.timeout(10000), redirect: 'error'
  });
  if (!res.ok) throw Object.assign(new Error('ECPay HTTP'), { httpStatus: res.status });
  const entries = new URLSearchParams(await res.text());
  const data = Object.fromEntries(entries);
  if (entries.size !== Object.keys(data).length || !valid(data) ||
      data.MerchantID !== MerchantID || data.MerchantTradeNo !== tx.merchant_trade_no ||
      data.TradeAmt !== String(tx.amount)) throw new Error('ECPay verification failed');
  if (data.TradeStatus === '1') {
    const time = data.PaymentDate?.replaceAll('/', '-').replace(' ', 'T');
    if (!data.TradeNo || !/^Credit/i.test(data.PaymentType) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(time)) throw new Error('Invalid trade');
    data.paidAt = new Date(time + '+08:00').toISOString();
  }
  return data;
}
module.exports = { config, form, query };
