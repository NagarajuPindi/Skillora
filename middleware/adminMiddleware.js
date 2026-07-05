// middleware/adminMiddleware.js
const db = require('../config/db');

async function adminMiddleware(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Unauthorized. Please login first.' });
  }

  // Check session flag first
  if (req.session.isAdmin) {
    return next();
  }

  // Double check in database to be safe
  try {
    const [rows] = await db.query('SELECT is_admin FROM users WHERE id = ?', [req.session.userId]);
    if (rows.length > 0 && rows[0].is_admin) {
      req.session.isAdmin = true; // Cache in session
      return next();
    }
    return res.status(403).json({ error: 'Forbidden. Admin access required.' });
  } catch (error) {
    console.error('Admin middleware check error:', error);
    return res.status(500).json({ error: 'Internal server error checking admin privileges.' });
  }
}

module.exports = adminMiddleware;
