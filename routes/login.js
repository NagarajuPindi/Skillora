// routes/login.js
const express = require('express');
const db = require('../config/db');

const router = express.Router();

// ==================== LOGIN USER ====================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const [users] = await db.query(
      'SELECT * FROM users WHERE email = ? AND password = ?',
      [email, password]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = users[0];
    
    // Create session
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.userEmail = user.email;
    req.session.isAdmin = !!user.is_admin;

    res.status(200).json({
      message: 'Login successful',
      user_id: user.id,
      name: user.name,
      email: user.email,
      skills_teach: user.skills_teach,
      skills_learn: user.skills_learn,
      rating: user.rating,
      isAdmin: user.is_admin,
      sessionCreated: true
    });
  } catch (error) {
    console.error('❌ Login error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
