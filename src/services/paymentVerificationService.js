const db = require('../database');
const gateway = require('./ecpayService');
const interval = 600000;
const active = new Set();
let blockedUntil = 0;

const settle = db.transaction((tx, result) => {
  const status = result.TradeStatus === '1' ? 'paid' :
    result.TradeStatus === '10200095' ? 'failed' : 'pending';
  if (status !== 'pending') {
    const change = db.prepare(`UPDATE orders SET status=?, paid_at=?
      WHERE id=? AND total_amount=? AND status='pending'`)
      .run(status, result.paidAt || null, tx.order_id, tx.amount);
    if (!change.changes) throw new Error('Order changed');
  }
  db.prepare(`UPDATE payment_transactions SET status=?, trade_status=?, ecpay_trade_no=?,
    payment_type=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(status,
    result.TradeStatus || null, result.TradeNo || null, result.PaymentType || null, tx.id);
});

async function verify(tx) {
  const now = Date.now();
  if (active.has(tx.id) || now < blockedUntil) return;
  const claimed = db.prepare(`UPDATE payment_transactions SET last_checked_at=?, next_check_at=?,
    check_count=check_count+1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'
    AND (last_checked_at IS NULL OR next_check_at<=?)`).run(now, now + interval, tx.id, now);
  if (!claimed.changes) return;
  active.add(tx.id);
  try {
    settle(tx, await gateway.query(tx));
  } catch (err) {
    if (err.httpStatus === 403) blockedUntil = Date.now() + 3 * interval;
    console.warn('綠界查款未確認', tx.id, err.httpStatus || err.name);
    throw err;
  } finally {
    active.delete(tx.id);
  }
}

function start() {
  // 每次只處理一筆，避免重啟時瞬間大量查詢。
  return setInterval(() => {
    if (active.size || Date.now() < blockedUntil) return;
    const tx = db.prepare(`SELECT * FROM payment_transactions WHERE status='pending'
      AND next_check_at<=? AND check_count<7 ORDER BY next_check_at LIMIT 1`).get(Date.now());
    if (tx) verify(tx).catch(() => {});
  }, 15000).unref();
}
module.exports = { verify, start };
