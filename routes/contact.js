// routes/contact.js
const express = require('express');
const db = require('../config/db');

const router = express.Router();

// ==================== SEND CONTACT MESSAGE ====================
router.post('/send-message', async (req, res) => {
  try {
    const { name, email, message } = req.body;

    if (!name || !email || !message) {
      return res.status(400).json({ error: 'Name, email, and message are required' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    if (message.trim().length < 10) {
      return res.status(400).json({ error: 'Message must be at least 10 characters' });
    }

    // Store in database
    const [result] = await db.query(
      'INSERT INTO contact_messages (name, email, message, created_at) VALUES (?, ?, ?, NOW())',
      [name, email, message]
    );

    res.status(201).json({
      message: 'Thank you for reaching out! We will get back to you soon.',
      messageId: result.insertId
    });
  } catch (error) {
    console.error('❌ Send message error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
