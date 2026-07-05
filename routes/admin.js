// routes/admin.js
const express = require('express');
const db = require('../config/db');
const adminMiddleware = require('../middleware/adminMiddleware');

const router = express.Router();

// Apply admin protection to all routes in this router
router.use(adminMiddleware);

// ==================== GET ALL USERS (ADMIN) ====================
router.get('/users', async (req, res) => {
  try {
    const [users] = await db.query(
      'SELECT id, name, email, skills_teach, skills_learn, bio, rating, is_admin, created_at FROM users ORDER BY id ASC'
    );
    res.status(200).json({ users });
  } catch (error) {
    console.error('❌ Admin get users error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET ALL SESSIONS (ADMIN) ====================
router.get('/sessions', async (req, res) => {
  try {
    const [sessions] = await db.query(
      `SELECT s.id, s.session_date, s.session_time, s.topic, s.platform, s.status, s.created_at,
              u1.name AS host_name, u2.name AS partner_name
       FROM sessions s
       JOIN users u1 ON s.user1_id = u1.id
       JOIN users u2 ON s.user2_id = u2.id
       ORDER BY s.created_at DESC`
    );
    res.status(200).json({ sessions });
  } catch (error) {
    console.error('❌ Admin get sessions error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET ANALYTICS SUMMARY (ADMIN) ====================
router.get('/analytics', async (req, res) => {
  try {
    // 1. Total counts
    const [userCount] = await db.query('SELECT COUNT(*) AS total FROM users');
    const [sessionCount] = await db.query('SELECT COUNT(*) AS total FROM sessions');
    const [completedSessionCount] = await db.query('SELECT COUNT(*) AS total FROM sessions WHERE status = "completed"');
    const [matchCount] = await db.query('SELECT COUNT(*) AS total FROM matches WHERE status = "accepted"');

    // 2. User Signups timeline (grouped by month or date)
    const [signupsTimeline] = await db.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS label, COUNT(*) AS count 
       FROM users 
       GROUP BY label 
       ORDER BY label ASC 
       LIMIT 30`
    );

    // 3. Sessions status distribution
    const [sessionsStatus] = await db.query(
      'SELECT status AS name, COUNT(*) AS value FROM sessions GROUP BY status'
    );

    // 4. Contact messages statistics
    const [contactMessagesCount] = await db.query('SELECT COUNT(*) AS total FROM contact_messages');
    const [unreadContactCount] = await db.query('SELECT COUNT(*) AS total FROM contact_messages WHERE is_read = FALSE');

    res.status(200).json({
      summary: {
        totalUsers: userCount[0].total,
        totalSessions: sessionCount[0].total,
        completedSessions: completedSessionCount[0].total,
        activeMatches: matchCount[0].total,
        totalContactMessages: contactMessagesCount[0].total,
        unreadContactMessages: unreadContactCount[0].total
      },
      timeline: signupsTimeline,
      statusDistribution: sessionsStatus
    });
  } catch (error) {
    console.error('❌ Admin get analytics error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET USER REPORTS (ADMIN) ====================
router.get('/reports', async (req, res) => {
  try {
    // Return custom session reviews that have ratings <= 2 as reported flags for safety,
    // or return simulated reports list. Let's query negative ratings.
    const [negativeReviews] = await db.query(
      `SELECT r.id, r.rating, r.review_text, r.created_at, 
              u_from.name AS reporter_name, u_to.name AS reported_user_name 
       FROM reviews r
       JOIN users u_from ON r.from_user_id = u_from.id
       JOIN users u_to ON r.to_user_id = u_to.id
       WHERE r.rating <= 2
       ORDER BY r.created_at DESC`
    );

    res.status(200).json({ reports: negativeReviews });
  } catch (error) {
    console.error('❌ Admin get reports error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
