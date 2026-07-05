// routes/dashboard.js
const express = require('express');
const db = require('../config/db');
const matchingService = require('../services/matchingService');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// ==================== GET DASHBOARD SUMMARY ====================
router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const userId = req.session.userId;

    // 1. Fetch User Core details & Profile Info
    const [users] = await db.query(
      'SELECT id, name, email, skills_teach, skills_learn, bio, rating FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = users[0];

    const [profiles] = await db.query(
      'SELECT portfolio_url, ai_score, linkedin_url, github_url, twitter_url, certifications, profile_pic_url FROM profiles WHERE user_id = ?',
      [userId]
    );
    const profile = profiles[0] || {};

    // 2. Fetch Core Stats
    // Active Matches count
    const [matchesCountRes] = await db.query(
      "SELECT COUNT(*) AS count FROM matches WHERE (user1_id = ? OR user2_id = ?) AND status = 'accepted'",
      [userId, userId]
    );
    const activeMatchesCount = matchesCountRes[0]?.count || 0;

    // Sessions Completed count
    const [sessionsCompletedRes] = await db.query(
      "SELECT COUNT(*) AS count FROM sessions WHERE (user1_id = ? OR user2_id = ?) AND status = 'completed'",
      [userId, userId]
    );
    const sessionsCompletedCount = sessionsCompletedRes[0]?.count || 0;

    // Average Rating
    const [ratingRes] = await db.query(
      'SELECT AVG(rating) AS avg, COUNT(*) AS count FROM reviews WHERE to_user_id = ?',
      [userId]
    );
    const averageRating = parseFloat(ratingRes[0]?.avg || user.rating || '0.0');
    const reviewsCount = ratingRes[0]?.count || 0;

    // Skills Shared count
    const skillsTeachList = user.skills_teach ? user.skills_teach.split(',').map(s => s.trim()).filter(Boolean) : [];
    const skillsLearnList = user.skills_learn ? user.skills_learn.split(',').map(s => s.trim()).filter(Boolean) : [];
    const skillsSharedCount = skillsTeachList.length;

    // 3. AI Matches (using matchingService)
    let aiMatches = [];
    try {
      aiMatches = await matchingService.getMatchesForUser(userId);
      // Limit to top 3 matches
      aiMatches = aiMatches.slice(0, 3);
    } catch (err) {
      console.error('Matching service error in dashboard:', err);
    }

    // 4. Recent Messages
    const [messagesRes] = await db.query(
      `SELECT m.id, m.sender_id, m.receiver_id, m.message_text, m.created_at,
              u_send.name AS sender_name, u_recv.name AS receiver_name
       FROM messages m
       JOIN users u_send ON m.sender_id = u_send.id
       JOIN users u_recv ON m.receiver_id = u_recv.id
       WHERE m.id IN (
           SELECT MAX(id) 
           FROM messages 
           WHERE sender_id = ? OR receiver_id = ? 
           GROUP BY CASE 
               WHEN sender_id = ? THEN receiver_id 
               ELSE sender_id 
           END
       )
       ORDER BY m.created_at DESC
       LIMIT 5`,
      [userId, userId, userId, userId]
    );

    // 5. Upcoming Sessions
    const [sessionsRes] = await db.query(
      `SELECT s.id, s.user1_id, s.user2_id, s.session_date, s.session_time, s.topic, s.platform, s.status,
              u1.name AS user1_name, u2.name AS user2_name
       FROM sessions s
       JOIN users u1 ON s.user1_id = u1.id
       JOIN users u2 ON s.user2_id = u2.id
       WHERE (s.user1_id = ? OR s.user2_id = ?) AND s.status IN ('pending', 'accepted')
       ORDER BY s.session_date ASC, s.session_time ASC
       LIMIT 5`,
      [userId, userId]
    );

    // 6. Recent Reviews
    const [reviewsRes] = await db.query(
      `SELECT r.rating, r.review_text, r.created_at, u.name AS reviewer_name
       FROM reviews r
       JOIN users u ON r.from_user_id = u.id
       WHERE r.to_user_id = ?
       ORDER BY r.created_at DESC
       LIMIT 5`,
      [userId]
    );

    // 7. Recent Notifications
    const [notificationsRes] = await db.query(
      `SELECT id, message, is_read, type, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 5`,
      [userId]
    );

    // 8. Dynamic Community Feed
    // Let's retrieve completed sessions from other users
    const [feedSessions] = await db.query(
      `SELECT s.topic, s.created_at, u1.name AS user1_name, u2.name AS user2_name
       FROM sessions s
       JOIN users u1 ON s.user1_id = u1.id
       JOIN users u2 ON s.user2_id = u2.id
       WHERE s.status = 'completed'
       ORDER BY s.created_at DESC
       LIMIT 3`
    );

    const [feedReviews] = await db.query(
      `SELECT r.rating, r.created_at, u_from.name AS from_name, u_to.name AS to_name
       FROM reviews r
       JOIN users u_from ON r.from_user_id = u_from.id
       JOIN users u_to ON r.to_user_id = u_to.id
       ORDER BY r.created_at DESC
       LIMIT 3`
    );

    const [feedSignups] = await db.query(
      `SELECT u.name, u.created_at, p.skills_teach
       FROM users u
       LEFT JOIN profiles p ON u.id = p.user_id
       ORDER BY u.created_at DESC
       LIMIT 3`
    );

    // Map into dynamic feed items
    const feedItems = [];
    
    feedSessions.forEach(item => {
      feedItems.push({
        type: 'session',
        title: `${item.user1_name} & ${item.user2_name}`,
        text: `Successfully completed a skill exchange session on: "${item.topic}".`,
        created_at: item.created_at,
        avatar_initials: getInitials(item.user1_name)
      });
    });

    feedReviews.forEach(item => {
      feedItems.push({
        type: 'review',
        title: `${item.from_name} ➔ ${item.to_name}`,
        text: `Left a ${item.rating}-star review after a productive learning session.`,
        created_at: item.created_at,
        avatar_initials: getInitials(item.from_name)
      });
    });

    feedSignups.forEach(item => {
      feedItems.push({
        type: 'signup',
        title: item.name,
        text: `Joined the SkillSwap community! Teaches: ${item.skills_teach || 'General skills'}.`,
        created_at: item.created_at,
        avatar_initials: getInitials(item.name)
      });
    });

    // Sort feed items by date desc
    feedItems.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const communityFeed = feedItems.slice(0, 5);

    // 9. Personal Activity Timeline (user specific)
    const timelineItems = [];
    
    // Sessions completed by this user
    const [userSessionsCompleted] = await db.query(
      `SELECT topic, created_at FROM sessions WHERE (user1_id = ? OR user2_id = ?) AND status = 'completed' ORDER BY created_at DESC LIMIT 3`,
      [userId, userId]
    );
    userSessionsCompleted.forEach(s => {
      timelineItems.push({
        text: `Completed Skill Exchange Session: "${s.topic}"`,
        date: s.created_at
      });
    });

    // Connections accepted
    const [userMatchesAccepted] = await db.query(
      `SELECT compatibility_score, created_at FROM matches WHERE (user1_id = ? OR user2_id = ?) AND status = 'accepted' ORDER BY created_at DESC LIMIT 3`,
      [userId, userId]
    );
    userMatchesAccepted.forEach(m => {
      timelineItems.push({
        text: `New Connection Established (Compatibility: ${m.compatibility_score}%)`,
        date: m.created_at
      });
    });

    // Reviews received
    const [userReviewsReceived] = await db.query(
      `SELECT rating, created_at FROM reviews WHERE to_user_id = ? ORDER BY created_at DESC LIMIT 3`,
      [userId]
    );
    userReviewsReceived.forEach(r => {
      timelineItems.push({
        text: `Received a ${r.rating}-star review from a learning partner`,
        date: r.created_at
      });
    });

    // Sort timeline items by date desc
    timelineItems.sort((a, b) => new Date(b.date) - new Date(a.date));
    const timeline = timelineItems.slice(0, 5);

    // 10. Achievements & Badges (dynamically computed)
    const badges = [];
    if (sessionsCompletedCount >= 10) {
      badges.push({ icon: '🏆', title: 'Top Mentor' });
    } else if (sessionsCompletedCount >= 1) {
      badges.push({ icon: '🤝', title: 'Verified Mentor' });
    }
    if (sessionsCompletedCount >= 5) {
      badges.push({ icon: '🎯', title: '5 Sessions' });
    }
    if (averageRating >= 4.8 && reviewsCount >= 1) {
      badges.push({ icon: '⭐', title: '5 Star Rating' });
    }
    if (skillsLearnList.length > 0) {
      badges.push({ icon: '🚀', title: 'Fast Learner' });
    }

    res.status(200).json({
      summary: {
        stats: {
          active_matches: activeMatchesCount,
          sessions_completed: sessionsCompletedCount,
          rating: averageRating,
          skills_shared: skillsSharedCount
        },
        skills_teach: skillsTeachList,
        skills_learn: skillsLearnList,
        aiMatches,
        recentMessages: messagesRes,
        upcomingSessions: sessionsRes,
        recentReviews: reviewsRes,
        notifications: notificationsRes,
        communityFeed,
        timeline,
        badges,
        profile_pic_url: profile.profile_pic_url || null
      }
    });

  } catch (error) {
    console.error('❌ Dashboard summary error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Helper function to extract initials
function getInitials(name) {
  if (!name) return '?';
  const parts = name.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return parts[0] ? parts[0][0].toUpperCase() : '?';
}

module.exports = router;
