const express = require('express');
const db = require('../db');

const router = express.Router();

// ==================== INITIALIZE CONTACT TABLE ====================

async function initializeContactTable() {
  try {
    const connection = await db.getConnection();

    await connection.query(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL,
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('✅ Contact messages table created/exists');
    connection.release();
  } catch (error) {
    console.error('❌ Contact table initialization error:', error.message);
  }
}

// Initialize on module load
initializeContactTable();

// ==================== SEND CONTACT MESSAGE ====================

router.post('/send-message', async (req, res) => {
  try {
    const { name, email, message } = req.body;

    console.log('[/api/contact/send-message] request body:', { name, email, message: message?.substring(0, 50) + '...' });

    // Validation
    if (!name || !email || !message) {
      return res.status(400).json({ error: 'Name, email, and message are required' });
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Message length validation
    if (message.trim().length < 10) {
      return res.status(400).json({ error: 'Message must be at least 10 characters' });
    }

    if (message.trim().length > 5000) {
      return res.status(400).json({ error: 'Message must be less than 5000 characters' });
    }

    // Store in database
    const connection = await db.getConnection();

    const [result] = await connection.query(
      'INSERT INTO contact_messages (name, email, message, created_at) VALUES (?, ?, ?, NOW())',
      [name, email, message]
    );

    connection.release();

    console.log('✅ Contact message saved:', { messageId: result.insertId, email });

    res.status(201).json({
      message: 'Thank you for reaching out! We will get back to you soon.',
      messageId: result.insertId
    });
  } catch (error) {
    console.error('Send message error:', error);
    const errorMessage =
      (error && (error.message || error.code || error.response || error.toString())) ||
      'Failed to send message';
    res.status(500).json({ error: errorMessage });
  }
});

// ==================== GET ALL CONTACT MESSAGES (ADMIN) ====================

router.get('/messages', async (req, res) => {
  try {
    const connection = await db.getConnection();

    const [messages] = await connection.query(
      'SELECT id, name, email, message, is_read, created_at FROM contact_messages ORDER BY created_at DESC'
    );

    connection.release();

    res.status(200).json({
      message: 'Contact messages fetched successfully',
      total: messages.length,
      messages
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== MARK MESSAGE AS READ ====================

router.put('/messages/:id/read', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({ error: 'Valid message ID is required' });
    }

    const connection = await db.getConnection();

    const [existing] = await connection.query('SELECT id FROM contact_messages WHERE id = ?', [id]);
    if (existing.length === 0) {
      connection.release();
      return res.status(404).json({ error: 'Message not found' });
    }

    await connection.query('UPDATE contact_messages SET is_read = TRUE WHERE id = ?', [id]);

    connection.release();

    res.status(200).json({ message: 'Message marked as read' });
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== DELETE CONTACT MESSAGE ====================

router.delete('/messages/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({ error: 'Valid message ID is required' });
    }

    const connection = await db.getConnection();

    const [existing] = await connection.query('SELECT id FROM contact_messages WHERE id = ?', [id]);
    if (existing.length === 0) {
      connection.release();
      return res.status(404).json({ error: 'Message not found' });
    }

    await connection.query('DELETE FROM contact_messages WHERE id = ?', [id]);

    connection.release();

    res.status(200).json({ message: 'Message deleted successfully' });
  } catch (error) {
    console.error('Delete message error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
