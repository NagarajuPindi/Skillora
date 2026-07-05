// routes/search.js
const express = require('express');
const db = require('../config/db');

const router = express.Router();

// ==================== SEARCH USERS / SKILLS ====================
router.get('/', async (req, res) => {
  try {
    const { q, teach, learn } = req.query;

    let sql = 'SELECT id, name, email, skills_teach, skills_learn, bio, rating FROM users WHERE 1=1';
    const params = [];

    // Filter by query string
    if (q) {
      sql += ' AND (name LIKE ? OR skills_teach LIKE ? OR skills_learn LIKE ? OR bio LIKE ?)';
      const term = `%${q}%`;
      params.push(term, term, term, term);
    }

    // Filter specifically by skills to teach
    if (teach) {
      sql += ' AND skills_teach LIKE ?';
      params.push(`%${teach}%`);
    }

    // Filter specifically by skills to learn
    if (learn) {
      sql += ' AND skills_learn LIKE ?';
      params.push(`%${learn}%`);
    }

    // Sort by highest rated
    sql += ' ORDER BY rating DESC';

    const [results] = await db.query(sql, params);

    res.status(200).json({
      message: 'Search query executed successfully',
      resultsCount: results.length,
      users: results
    });
  } catch (error) {
    console.error('❌ Search error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
