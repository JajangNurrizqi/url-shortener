const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET;

function noCache(req, res, next) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
}

function requireAuthPage(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login.html');

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      res.clearCookie('token', { path: '/' });
      return res.redirect('/login.html');
    }
    req.user = user;
    next();
  });
}

function requireAuthAPI(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Silakan login terlebih dahulu' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Sesi habis, silakan login ulang' });
    req.user = user;
    next();
  });
}

module.exports = { noCache, requireAuthPage, requireAuthAPI };
