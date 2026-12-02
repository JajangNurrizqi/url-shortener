const jwt = require('jsonwebtoken');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET belum diatur di environment variables');
  return secret;
};

function verifyTokenFromCookie(req) {
  const token = req.cookies?.token;
  if (!token) return null;
  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
}

function noCache(req, res, next) {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    Pragma: 'no-cache',
    Expires: '0',
  });
  next();
}

function requireAuthPage(req, res, next) {
  const user = verifyTokenFromCookie(req);
  if (!user) {
    res.clearCookie('token', { path: '/' });
    return res.redirect('/login.html');
  }
  req.user = user;
  next();
}

function requireAuthAPI(req, res, next) {
  const user = verifyTokenFromCookie(req);
  if (!user) {
    res.clearCookie('token', { path: '/' });
    return res.status(401).json({ error: 'Silakan login terlebih dahulu' });
  }
  req.user = user;
  next();
}

module.exports = { noCache, requireAuthPage, requireAuthAPI, verifyTokenFromCookie };
