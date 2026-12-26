const { createHash, timingSafeEqual } = require('node:crypto');

function sign(fields, key = process.env.ECPAY_HASH_KEY, iv = process.env.ECPAY_HASH_IV) {
  const pairs = Object.keys(fields).filter(k => k !== 'CheckMacValue')
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    .map(k => k + '=' + fields[k]).join('&');
  const encoded = encodeURIComponent('HashKey=' + key + '&' + pairs + '&HashIV=' + iv)
    .replace(/%20/g, '+').replace(/~/g, '%7E').replace(/'/g, '%27').toLowerCase();
  return createHash('sha256').update(encoded).digest('hex').toUpperCase();
}

function valid(fields) {
  return /^[A-F0-9]{64}$/.test(fields.CheckMacValue || '') &&
    timingSafeEqual(Buffer.from(sign(fields)), Buffer.from(fields.CheckMacValue));
}
module.exports = { sign, valid };
