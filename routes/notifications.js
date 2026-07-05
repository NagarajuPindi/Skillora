// routes/notifications.js
const express = require('express');
const db = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// ==================== GET ALL USER NOTIFICATIONS ====================
router.get('/:userId', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (parseInt(userId) !== req.session.userId) {
      return res.status(403).json({ error: 'Forbidden. Access denied.' });
    }

    const [notifications] = await db.query(
      'SELECT id, message, is_read, type, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [userId]
    );

    res.status(200).json({ notifications });
  } catch (error) {
    console.error('❌ Get notifications error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== MARK NOTIFICATION AS READ ====================
router.put('/:id/read', authMiddleware, async (req, res) => {
  try {
    const notificationId = req.params.id;
    const userId = req.session.userId;

    // Check ownership
    const [notif] = await db.query('SELECT user_id FROM notifications WHERE id = ?', [notificationId]);
    if (notif.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    if (notif[0].user_id !== userId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this notification.' });
    }

    await db.query('UPDATE notifications SET is_read = TRUE WHERE id = ?', [notificationId]);

    res.status(200).json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('❌ Mark notification read error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
