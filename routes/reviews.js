// routes/reviews.js
const express = require('express');
const db = require('../config/db');
const notificationService = require('../services/notificationService');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// ==================== SUBMIT SESSION REVIEW ====================
router.post('/submit', authMiddleware, async (req, res) => {
  try {
    const from_user_id = req.session.userId;
    const { to_user_id, rating, review_text, session_id } = req.body;

    // Validate inputs
    if (!to_user_id || !rating || !review_text || !session_id) {
      return res.status(400).json({ error: 'All fields (to_user_id, rating, review_text, session_id) are required.' });
    }

    const rNum = parseInt(rating);
    if (isNaN(rNum) || rNum < 1 || rNum > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    // Verify session participation and verify session exists
    const [sessions] = await db.query('SELECT * FROM sessions WHERE id = ?', [session_id]);
    if (sessions.length === 0) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const session = sessions[0];
    if (session.user1_id !== from_user_id && session.user2_id !== from_user_id) {
      return res.status(403).json({ error: 'Forbidden. You are not a participant in this session.' });
    }

    // Check if user has already reviewed this session
    const [existingReview] = await db.query(
      'SELECT id FROM reviews WHERE from_user_id = ? AND session_id = ?',
      [from_user_id, session_id]
    );

    if (existingReview.length > 0) {
      return res.status(409).json({ error: 'You have already submitted a review for this session.' });
    }

    // Insert review into table
    await db.query(
      'INSERT INTO reviews (from_user_id, to_user_id, rating, review_text, session_id, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [from_user_id, to_user_id, rNum, review_text, session_id]
    );

    // Calculate new average rating for the target user (to_user_id)
    const [avgResult] = await db.query(
      'SELECT AVG(rating) AS avg_rating FROM reviews WHERE to_user_id = ?',
      [to_user_id]
    );

    const newAvg = parseFloat(avgResult[0].avg_rating || '0').toFixed(1);

    // Update target user's rating in users table
    await db.query('UPDATE users SET rating = ? WHERE id = ?', [newAvg, to_user_id]);

    // Send notifications
    const reviewerName = req.session.userName || 'A user';
    await notificationService.createNotification(
      to_user_id,
      `⭐️ ${reviewerName} left you a review: "${rNum} stars - ${review_text.substring(0, 40)}..."`,
      'session'
    );

    res.status(201).json({
      message: 'Review submitted and rating calculated successfully!',
      rating: newAvg
    });
  } catch (error) {
    console.error('❌ Submit review error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET REVIEWS FOR A USER ====================
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const [reviews] = await db.query(
      `SELECT r.id, r.rating, r.review_text, r.created_at, u.name AS reviewer_name 
       FROM reviews r 
       JOIN users u ON r.from_user_id = u.id 
       WHERE r.to_user_id = ? 
       ORDER BY r.created_at DESC`,
      [userId]
    );

    res.status(200).json({ reviews });
  } catch (error) {
    console.error('❌ Get reviews error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
