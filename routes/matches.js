// routes/matches.js
const express = require('express');
const db = require('../config/db');
const matchingService = require('../services/matchingService');
const notificationService = require('../services/notificationService');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// ==================== GET DYNAMIC AI MATCHES ====================
router.get('/:userId', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Safety check
    if (parseInt(userId) !== req.session.userId) {
      return res.status(403).json({ error: 'Forbidden. You can only request your own matches.' });
    }

    const matches = await matchingService.getMatchesForUser(userId);
    res.status(200).json({ matches });
  } catch (error) {
    console.error('❌ Get matches error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== INITIATE MATCH / CONNECTION REQUEST ====================
router.post('/request', authMiddleware, async (req, res) => {
  try {
    const from_user_id = req.session.userId;
    const { to_user_id, message } = req.body;

    if (!to_user_id) {
      return res.status(400).json({ error: 'Target user ID (to_user_id) is required.' });
    }

    if (from_user_id === parseInt(to_user_id)) {
      return res.status(400).json({ error: 'You cannot connect with yourself.' });
    }

    // Check if request or connection already exists
    const [existing] = await db.query(
      'SELECT id, status FROM matches WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)',
      [from_user_id, to_user_id, to_user_id, from_user_id]
    );

    if (existing.length > 0) {
      return res.status(409).json({ 
        message: 'A connection request already exists between you.', 
        status: existing[0].status 
      });
    }

    // Calculate compatibility score
    const matchesList = await matchingService.getMatchesForUser(from_user_id);
    const specificMatch = matchesList.find(m => m.user_id === parseInt(to_user_id));
    const score = specificMatch ? specificMatch.compatibility : 50; // default 50 if skills list not loaded

    // Insert into matches table
    const [result] = await db.query(
      'INSERT INTO matches (user1_id, user2_id, compatibility_score, status, created_at) VALUES (?, ?, ?, "pending", NOW())',
      [from_user_id, to_user_id, score]
    );

    // Notify receiving user
    const senderName = req.session.userName || 'Someone';
    await notificationService.createNotification(
      to_user_id,
      `${senderName} wants to exchange skills with you! Compatibility: ${score}%`,
      'match'
    );

    res.status(201).json({
      message: 'Connection request sent successfully!',
      requestId: result.insertId,
      compatibilityScore: score
    });
  } catch (error) {
    console.error('❌ Match request error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== ACCEPT OR DECLINE CONNECTION REQUEST ====================
router.put('/request/:id', authMiddleware, async (req, res) => {
  try {
    const requestId = req.params.id;
    const { status } = req.body; // 'accepted' or 'rejected'
    const userId = req.session.userId;

    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Choose accepted or rejected.' });
    }

    // Fetch the request, verify recipient
    const [requests] = await db.query('SELECT * FROM matches WHERE id = ?', [requestId]);
    if (requests.length === 0) {
      return res.status(404).json({ error: 'Connection request not found.' });
    }

    const request = requests[0];
    
    // Only the target user (user2_id) can approve/reject the request
    if (request.user2_id !== userId) {
      return res.status(403).json({ error: 'Forbidden. You are not authorized to respond to this request.' });
    }

    // Update status
    await db.query('UPDATE matches SET status = ? WHERE id = ?', [status, requestId]);

    // Send notifications
    const responderName = req.session.userName || 'Someone';
    const msg = status === 'accepted' 
      ? `🎉 ${responderName} accepted your skill exchange connection!`
      : `😔 ${responderName} declined your connection request.`;
    
    await notificationService.createNotification(request.user1_id, msg, 'match');

    res.status(200).json({ 
      message: `Connection request successfully ${status}!`,
      status: status
    });
  } catch (error) {
    console.error('❌ Respond request error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET ACTIVE CONNECTIONS AND REQUESTS ====================
router.get('/requests/list', authMiddleware, async (req, res) => {
  try {
    const userId = req.session.userId;

    // Get incoming requests
    const [incoming] = await db.query(
      `SELECT m.id, m.compatibility_score, m.status, m.created_at, u.id AS sender_id, u.name AS sender_name, u.skills_teach, u.skills_learn 
       FROM matches m 
       JOIN users u ON m.user1_id = u.id 
       WHERE m.user2_id = ? AND m.status = "pending"`,
      [userId]
    );

    // Get outgoing requests
    const [outgoing] = await db.query(
      `SELECT m.id, m.compatibility_score, m.status, m.created_at, u.id AS recipient_id, u.name AS recipient_name, u.skills_teach, u.skills_learn 
       FROM matches m 
       JOIN users u ON m.user2_id = u.id 
       WHERE m.user1_id = ? AND m.status = "pending"`,
      [userId]
    );

    // Get accepted connections
    const [connections] = await db.query(
      `SELECT m.id, m.compatibility_score, m.created_at, 
              u.id AS partner_id, u.name AS partner_name, u.email AS partner_email, u.skills_teach, u.skills_learn 
       FROM matches m 
       JOIN users u ON (m.user1_id = u.id AND m.user2_id = ?) OR (m.user2_id = u.id AND m.user1_id = ?)
       WHERE m.status = "accepted" AND u.id != ?`,
      [userId, userId, userId]
    );

    res.status(200).json({
      incoming,
      outgoing,
      connections
    });
  } catch (error) {
    console.error('❌ Get requests error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
