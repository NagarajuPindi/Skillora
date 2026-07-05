// routes/messages.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Ensure upload directories exist
const chatDir = path.join(__dirname, '../uploads/chat');
if (!fs.existsSync(chatDir)) {
  fs.mkdirSync(chatDir, { recursive: true });
}

// Multer storage configuration for chat attachments
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, chatDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'chat-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

// ==================== GET CHAT HISTORY ====================
router.get('/history/:otherUserId', authMiddleware, async (req, res) => {
  try {
    const sender_id = req.session.userId;
    const { otherUserId } = req.params;

    const [messages] = await db.query(
      `SELECT id, sender_id, receiver_id, message_text, file_url, created_at 
       FROM messages 
       WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) 
       ORDER BY created_at ASC`,
      [sender_id, otherUserId, otherUserId, sender_id]
    );

    res.status(200).json({ messages });
  } catch (error) {
    console.error('❌ Get chat error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== SEND MESSAGE ====================
router.post('/send', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    const sender_id = req.session.userId;
    const { receiver_id, message_text } = req.body;
    let file_url = '';

    if (!receiver_id) {
      return res.status(400).json({ error: 'Receiver ID is required' });
    }

    if (req.file) {
      file_url = '/uploads/chat/' + req.file.filename;
    }

    if (!message_text && !file_url) {
      return res.status(400).json({ error: 'Cannot send empty message' });
    }

    // Insert into db
    const [result] = await db.query(
      'INSERT INTO messages (sender_id, receiver_id, message_text, file_url, created_at) VALUES (?, ?, ?, ?, NOW())',
      [sender_id, receiver_id, message_text || null, file_url || null]
    );

    const newMessage = {
      id: result.insertId,
      sender_id,
      receiver_id: parseInt(receiver_id),
      message_text,
      file_url,
      created_at: new Date()
    };

    // Emit socket event if active (we will attach io instance to express app)
    const io = req.app.get('socketio');
    if (io) {
      // Emit to receiver's private room
      io.to(`user_${receiver_id}`).emit('new_message', newMessage);
      io.to(`user_${sender_id}`).emit('new_message', newMessage);
    }

    res.status(201).json({
      message: 'Message sent successfully',
      newMessage
    });
  } catch (error) {
    console.error('❌ Send message error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET ACTIVE CHAT CONTACTS ====================
router.get('/contacts', authMiddleware, async (req, res) => {
  try {
    const userId = req.session.userId;

    // Fetch users with whom connection is accepted
    const [connections] = await db.query(
      `SELECT DISTINCT u.id, u.name, u.email, u.rating 
       FROM matches m 
       JOIN users u ON (m.user1_id = u.id AND m.user2_id = ?) OR (m.user2_id = u.id AND m.user1_id = ?)
       WHERE m.status = "accepted" AND u.id != ?`,
      [userId, userId, userId]
    );

    // Fetch users with whom messages have been exchanged (even if request is not explicitly accepted)
    const [messagedUsers] = await db.query(
      `SELECT DISTINCT u.id, u.name, u.email, u.rating 
       FROM messages msg 
       JOIN users u ON (msg.sender_id = u.id AND msg.receiver_id = ?) OR (msg.receiver_id = u.id AND msg.sender_id = ?)
       WHERE u.id != ?`,
      [userId, userId, userId]
    );

    // Merge connection lists uniquely
    const contactMap = new Map();
    connections.forEach(c => contactMap.set(c.id, { ...c, isConnected: true }));
    messagedUsers.forEach(m => {
      if (!contactMap.has(m.id)) {
        contactMap.set(m.id, { ...m, isConnected: false });
      }
    });

    const contacts = Array.from(contactMap.values());
    res.status(200).json({ contacts });
  } catch (error) {
    console.error('❌ Get contacts error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
