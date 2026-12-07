// Blocks MongoDB operator injection ($where, $gt, a.b) and strips HTML angle brackets
const clean = (value, key) => {
  if (Array.isArray(value)) return value.map((v) => clean(v));
  if (value && typeof value === 'object') {
    return Object.keys(value).reduce((acc, k) => {
      if (k.startsWith('$') || k.includes('.')) return acc; // drop dangerous keys
      acc[k] = clean(value[k], k);
      return acc;
    }, {});
  }
  if (typeof value === 'string' && key !== 'password') return value.replace(/[<>]/g, '').trim();
  return value;
};

module.exports = (req, _res, next) => {
  if (req.body) req.body = clean(req.body);
  if (req.query) req.query = clean(req.query);
  next();
};
