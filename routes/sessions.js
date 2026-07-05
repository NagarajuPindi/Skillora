// routes/sessions.js
const express = require('express');
const db = require('../config/db');
const notificationService = require('../services/notificationService');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// ==================== GET USER SESSIONS ====================
router.get('/user/:userId', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (parseInt(userId) !== req.session.userId) {
      return res.status(403).json({ error: 'Forbidden. Access denied.' });
    }

    const [sessions] = await db.query(
      `SELECT s.id, s.user1_id, s.user2_id, s.session_date, s.session_time, s.topic, s.platform, s.status, s.notes, s.tasks, s.files,
              u1.name AS user1_name, u2.name AS user2_name 
       FROM sessions s 
       JOIN users u1 ON s.user1_id = u1.id 
       JOIN users u2 ON s.user2_id = u2.id 
       WHERE s.user1_id = ? OR s.user2_id = ?
       ORDER BY s.session_date DESC, s.session_time DESC`,
      [userId, userId]
    );

    // Map sessions to specify partner info relative to the current logged-in user
    const formattedSessions = sessions.map(session => {
      const isUser1 = session.user1_id === parseInt(userId);
      return {
        id: session.id,
        partner_id: isUser1 ? session.user2_id : session.user1_id,
        partner_name: isUser1 ? session.user2_name : session.user1_name,
        session_date: session.session_date,
        session_time: session.session_time,
        topic: session.topic,
        platform: session.platform,
        status: session.status,
        notes: session.notes || '',
        tasks: session.tasks ? JSON.parse(session.tasks) : [],
        files: session.files ? JSON.parse(session.files) : [],
        isHost: isUser1
      };
    });

    res.status(200).json({ sessions: formattedSessions });
  } catch (error) {
    console.error('❌ Get user sessions error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== BOOK A SESSION ====================
router.post('/book', authMiddleware, async (req, res) => {
  try {
    const user1_id = req.session.userId; // host booking the session
    const { partner_id, session_date, session_time, topic } = req.body;

    if (!partner_id || !session_date || !session_time || !topic) {
      return res.status(400).json({ error: 'All booking fields are required.' });
    }

    if (user1_id === parseInt(partner_id)) {
      return res.status(400).json({ error: 'You cannot book a session with yourself.' });
    }

    // Default checklist/tasks initialization
    const initialTasks = JSON.stringify([
      { id: 1, text: 'Discuss teaching agenda', done: false },
      { id: 2, text: 'Practice skills interactive tasks', done: false }
    ]);
    const initialFiles = JSON.stringify([]);

    // Insert session
    const [result] = await db.query(
      `INSERT INTO sessions (user1_id, user2_id, session_date, session_time, topic, platform, status, notes, tasks, files, created_at) 
       VALUES (?, ?, ?, ?, ?, "Skillora Room", "pending", "No notes created yet.", ?, ?, NOW())`,
      [user1_id, partner_id, session_date, session_time, topic, initialTasks, initialFiles]
    );

    // Notify partner
    const hostName = req.session.userName || 'Someone';
    await notificationService.createNotification(
      partner_id,
      `📅 ${hostName} has scheduled a session request: "${topic}" on ${session_date} at ${session_time}`,
      'session'
    );

    res.status(201).json({
      message: 'Session booked successfully! Awaiting host response.',
      sessionId: result.insertId
    });
  } catch (error) {
    console.error('❌ Session booking error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== UPDATE SESSION STATUS (ACCEPT / REJECT / CANCEL / COMPLETE) ====================
router.put('/:id/status', authMiddleware, async (req, res) => {
  try {
    const sessionId = req.params.id;
    const { status } = req.body; // 'accepted', 'rejected', 'cancelled', 'completed'
    const userId = req.session.userId;

    if (!['accepted', 'rejected', 'cancelled', 'completed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status update.' });
    }

    // Fetch session details
    const [sessions] = await db.query('SELECT * FROM sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    const session = sessions[0];

    // Auth validation
    if (session.user1_id !== userId && session.user2_id !== userId) {
      return res.status(403).json({ error: 'Forbidden. You are not a participant of this session.' });
    }

    // Recipient check: Rejecting/Accepting should be done by the invitee (user2_id)
    if (['accepted', 'rejected'].includes(status) && session.user2_id !== userId) {
      return res.status(403).json({ error: 'Forbidden. Only the invitee can accept or decline.' });
    }

    // Update status in db
    await db.query('UPDATE sessions SET status = ? WHERE id = ?', [status, sessionId]);

    // Send notifications
    const actorName = req.session.userName || 'Someone';
    const targetUser = session.user1_id === userId ? session.user2_id : session.user1_id;
    
    let notificationMsg = '';
    if (status === 'accepted') {
      notificationMsg = `✅ ${actorName} accepted your session booking: "${session.topic}"`;
    } else if (status === 'rejected') {
      notificationMsg = `❌ ${actorName} declined your session request: "${session.topic}"`;
    } else if (status === 'cancelled') {
      notificationMsg = `⚠️ ${actorName} cancelled the session: "${session.topic}"`;
    } else if (status === 'completed') {
      notificationMsg = `🎓 Session completed: "${session.topic}". Please submit a review!`;
    }

    await notificationService.createNotification(targetUser, notificationMsg, 'session');

    res.status(200).json({ 
      message: `Session has been successfully marked as ${status}!`,
      status
    });
  } catch (error) {
    console.error('❌ Update session status error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== COLLABORATIVE ROOM SYNC (NOTES / CHECKLIST / FILES) ====================
router.put('/:id/collaboration', authMiddleware, async (req, res) => {
  try {
    const sessionId = req.params.id;
    const { notes, tasks, files } = req.body;
    const userId = req.session.userId;

    // Check if session exists and user is participant
    const [sessions] = await db.query('SELECT * FROM sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    const session = sessions[0];
    if (session.user1_id !== userId && session.user2_id !== userId) {
      return res.status(403).json({ error: 'Forbidden. You are not a participant in this session.' });
    }

    // Build update dynamic fields
    const updates = [];
    const params = [];

    if (notes !== undefined) {
      updates.push('notes = ?');
      params.push(notes);
    }
    if (tasks !== undefined) {
      updates.push('tasks = ?');
      params.push(typeof tasks === 'object' ? JSON.stringify(tasks) : tasks);
    }
    if (files !== undefined) {
      updates.push('files = ?');
      params.push(typeof files === 'object' ? JSON.stringify(files) : files);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No collaboration fields provided for update.' });
    }

    params.push(sessionId);
    await db.query(`UPDATE sessions SET ${updates.join(', ')} WHERE id = ?`, params);

    // Emit live sync websocket event if available
    const io = req.app.get('socketio');
    if (io) {
      const room = `session_${sessionId}`;
      io.to(room).emit('collaboration_update', {
        notes: notes,
        tasks: tasks ? (typeof tasks === 'string' ? JSON.parse(tasks) : tasks) : undefined,
        files: files ? (typeof files === 'string' ? JSON.parse(files) : files) : undefined
      });
    }

    res.status(200).json({ message: 'Session workspace synchronized successfully.' });
  } catch (error) {
    console.error('❌ Sync session collaboration error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET SPECIFIC SESSION DETAILS ====================
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const sessionId = req.params.id;
    const userId = req.session.userId;

    const [sessions] = await db.query(
      `SELECT s.*, u1.name AS host_name, u2.name AS invitee_name 
       FROM sessions s
       JOIN users u1 ON s.user1_id = u1.id
       JOIN users u2 ON s.user2_id = u2.id
       WHERE s.id = ?`,
      [sessionId]
    );

    if (sessions.length === 0) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    const s = sessions[0];

    // Auth check
    if (s.user1_id !== userId && s.user2_id !== userId) {
      return res.status(403).json({ error: 'Forbidden. Access denied.' });
    }

    res.status(200).json({
      session: {
        id: s.id,
        user1_id: s.user1_id,
        user2_id: s.user2_id,
        host_name: s.host_name,
        invitee_name: s.invitee_name,
        session_date: s.session_date,
        session_time: s.session_time,
        topic: s.topic,
        platform: s.platform,
        status: s.status,
        notes: s.notes || '',
        tasks: s.tasks ? JSON.parse(s.tasks) : [],
        files: s.files ? JSON.parse(s.files) : []
      }
    });
  } catch (error) {
    console.error('❌ Get specific session error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
