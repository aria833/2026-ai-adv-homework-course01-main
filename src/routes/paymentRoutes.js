const router = require('express').Router();
const { randomUUID, randomBytes } = require('node:crypto');
const db = require('../database');
const gateway = require('../services/ecpayService');
const { verify } = require('../services/paymentVerificationService');
const auth = require('../middleware/authMiddleware');

function load(req, res, next) {
  req.order = db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(req.params.id, req.user.userId);
  if (!req.order) return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  req.tx = db.prepare('SELECT * FROM payment_transactions WHERE order_id=?').get(req.order.id);
  next();
}

/**
 * @openapi
 * /api/orders/{id}/payment:
 *   post:
 *     summary: 建立綠界信用卡付款表單
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       '200': { description: 回傳 action、method、params }
 *       '401': { description: 未登入 }
 *       '404': { description: 查無本人訂單 }
 *       '409': { description: 已建立付款或非待付款 }
 */
router.post('/:id/payment', auth, load, (req, res) => {
  const order = req.order;
  if (order.status !== 'pending' || req.tx) {
    return res.status(409).json({ data: null, error: 'INVALID_STATUS', message: '請確認既有付款狀態' });
  }
  const tx = {
    id: randomUUID(), order_id: order.id, amount: order.total_amount,
    merchant_trade_no: 'FL' + randomBytes(9).toString('hex'),
    trade_date: new Date(Date.now() + 28800000).toISOString().slice(0, 19).replace('T', ' ').replaceAll('-', '/'),
    next_check_at: Date.now() + 600000
  };
  const data = gateway.form(tx);
  db.prepare(`INSERT INTO payment_transactions
    (id,order_id,amount,merchant_trade_no,trade_date,next_check_at)
    VALUES (@id,@order_id,@amount,@merchant_trade_no,@trade_date,@next_check_at)`).run(tx);
  res.json({ data, error: null, message: '付款資料建立成功' });
});

/**
 * @openapi
 * /api/orders/{id}/payment/verify:
 *   post:
 *     summary: 向綠界查詢並核對付款結果
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       '200': { description: 訂單狀態、金額與付款時間 }
 *       '401': { description: 未登入 }
 *       '404': { description: 查無本人訂單 }
 *       '409': { description: 尚未建立付款 }
 *       '502': { description: 查詢或驗證失敗 }
 */
router.post('/:id/payment/verify', auth, load, async (req, res, next) => {
  if (!req.tx) return res.status(409).json({ data: null, error: 'NO_PAYMENT', message: '尚未發起付款' });
  try {
    if (req.order.status === 'pending') await verify(req.tx);
  } catch {
    return res.status(502).json({ data: null, error: 'VERIFY_FAILED', message: '暫時無法確認付款，請稍後查詢' });
  }
  try {
    const data = db.prepare('SELECT status,total_amount,paid_at FROM orders WHERE id=?').get(req.order.id);
    res.json({ data, error: null, message: '已取得付款狀態' });
  } catch (err) { next(err); }
});
module.exports = router;
