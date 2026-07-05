// middleware/authMiddleware.js

function authMiddleware(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized. Please login first.' });
}

module.exports = authMiddleware;
