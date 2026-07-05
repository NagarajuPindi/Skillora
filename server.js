const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const socketIo = require('socket.io');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
require('dotenv').config();

const db = require('./config/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Create HTTP server and initialize Socket.IO
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Cache socketio instance for use inside routes
app.set('socketio', io);

// ==================== SESSION CONFIGURATION ====================
const sessionStore = new MySQLStore({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD === 'your_password_here' ? 'root' : (process.env.DB_PASSWORD || 'root'),
  database: process.env.DB_NAME || 'skillswap',
  clearExpired: true,
  checkExpirationInterval: 900000, // 15 minutes
  createDatabaseTable: true,
  schema: {
    tableName: 'user_sessions'
  }
});

app.use(session({
  key: 'skillswap_session',
  secret: process.env.SESSION_SECRET || 'skillswap-secret-key-2026',
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true if running over HTTPS
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  }
}));

// ==================== MIDDLEWARE ====================
app.use(cors({
  origin: true, // Allow client origin
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request Logger
app.use((req, res, next) => {
  console.log('>>', req.method, req.path);
  next();
});

// Serve uploads folder as static
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// Serve static client files
app.use(express.static(path.join(__dirname)));

// Serve navbar with server-side session-aware injection
const fs = require('fs');
app.get('/navbar', (req, res) => {
  try {
    const navbarPath = path.join(__dirname, 'navbar.html');
    let html = fs.readFileSync(navbarPath, 'utf8');

    if (req.session && req.session.userId) {
      const name = req.session.userName || '';
      const initial = name ? name.charAt(0).toUpperCase() : '';
      const injectScript = `\n<script>(function(){try{var auth=document.getElementById('authButtons'); if(auth) auth.style.display='none'; var up=document.getElementById('userProfile'); if(up) up.style.display='flex'; var un=document.getElementById('userName'); if(un) un.textContent=${JSON.stringify(name)}; var ua=document.getElementById('userAvatar'); if(ua) ua.textContent=${JSON.stringify(initial)};}catch(e){} })();</script>\n`;
      html = html.replace('</body>', injectScript + '</body>');
    }

    res.send(html);
  } catch (err) {
    console.error('❌ Failed to serve navbar:', err);
    res.status(500).send('Failed to load navbar');
  }
});

// ==================== INITIALIZE DATABASE SCHEMA ====================
async function initializeDatabase() {
  try {
    const connection = await db.getConnection();

    // 1. Users Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(100) NOT NULL,
        skills_teach TEXT,
        skills_learn TEXT,
        bio TEXT,
        rating DECIMAL(3,1) DEFAULT 0,
        is_admin BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Users table initialized');

    // Migration: Add is_admin column if it doesn't exist
    try {
      await connection.query('ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT FALSE');
      console.log('✅ Added missing is_admin column to users table');
    } catch (err) {
      if (!err.message.includes('Duplicate column name')) {
        console.error('⚠️ Failed to check/add is_admin column:', err.message);
      }
    }


    // 2. Profiles Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS profiles (
        user_id INT PRIMARY KEY,
        bio TEXT,
        skills_teach TEXT,
        skills_learn TEXT,
        availability TEXT,
        resume_url VARCHAR(255),
        certificate_url VARCHAR(255),
        portfolio_url VARCHAR(255),
        ai_score INT DEFAULT 0,
        linkedin_url VARCHAR(255) DEFAULT NULL,
        github_url VARCHAR(255) DEFAULT NULL,
        twitter_url VARCHAR(255) DEFAULT NULL,
        certifications TEXT DEFAULT NULL,
        aadhaar_number VARCHAR(12) DEFAULT NULL,
        age INT DEFAULT NULL,
        gender VARCHAR(20) DEFAULT NULL,
        occupation VARCHAR(50) DEFAULT NULL,
        profile_pic_url VARCHAR(255) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Profiles table initialized');

    // Migration: Add new columns to profiles table if missing
    const columnsToMigrate = [
      { name: 'linkedin_url', spec: 'VARCHAR(255) DEFAULT NULL' },
      { name: 'github_url', spec: 'VARCHAR(255) DEFAULT NULL' },
      { name: 'twitter_url', spec: 'VARCHAR(255) DEFAULT NULL' },
      { name: 'certifications', spec: 'TEXT DEFAULT NULL' },
      { name: 'aadhaar_number', spec: 'VARCHAR(12) DEFAULT NULL' },
      { name: 'age', spec: 'INT DEFAULT NULL' },
      { name: 'gender', spec: 'VARCHAR(20) DEFAULT NULL' },
      { name: 'occupation', spec: 'VARCHAR(50) DEFAULT NULL' },
      { name: 'profile_pic_url', spec: 'VARCHAR(255) DEFAULT NULL' }
    ];

    for (const col of columnsToMigrate) {
      try {
        await connection.query(`ALTER TABLE profiles ADD COLUMN ${col.name} ${col.spec}`);
        console.log(`✅ Added missing column '${col.name}' to profiles table`);
      } catch (err) {
        if (!err.message.includes('Duplicate column name')) {
          console.error(`⚠️ Failed to check/add column '${col.name}':`, err.message);
        }
      }
    }

    // 3. Matches Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS matches (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user1_id INT NOT NULL,
        user2_id INT NOT NULL,
        compatibility_score INT DEFAULT 0,
        status ENUM('pending', 'accepted', 'rejected') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user1_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (user2_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Matches table initialized');

    // 4. Messages Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        sender_id INT NOT NULL,
        receiver_id INT NOT NULL,
        message_text TEXT,
        file_url VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Messages table initialized');

    // 5. Sessions Table (enhanced configuration)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user1_id INT NOT NULL,
        user2_id INT NOT NULL,
        session_date DATE NOT NULL,
        session_time TIME NOT NULL,
        topic VARCHAR(255) NOT NULL,
        platform VARCHAR(50) DEFAULT 'Skillora Room',
        status ENUM('pending', 'accepted', 'rejected', 'completed', 'cancelled') DEFAULT 'pending',
        notes TEXT,
        tasks TEXT,
        files TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user1_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (user2_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Sessions table initialized');

    // 6. Reviews Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id INT AUTO_INCREMENT PRIMARY KEY,
        from_user_id INT NOT NULL,
        to_user_id INT NOT NULL,
        rating INT CHECK(rating >= 1 AND rating <= 5),
        review_text TEXT,
        session_id INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Reviews table initialized');

    // 7. Notifications Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        type VARCHAR(50) DEFAULT 'general',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Notifications table initialized');

    // 8. Contact Messages Table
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
    console.log('✅ Contact messages table initialized');

    // Ensure default admin user exists for testing
    const [admins] = await connection.query('SELECT * FROM users WHERE email = "admin@skillora.com"');
    if (admins.length === 0) {
      await connection.query(
        'INSERT INTO users (name, email, password, is_admin, skills_teach, skills_learn, bio) VALUES ("System Admin", "admin@skillora.com", "admin123", TRUE, "Management", "AI", "Default Platform Administrator")',
      );
      console.log('👑 Default Admin account created: admin@skillora.com / admin123');
    }

    connection.release();
  } catch (error) {
    console.error('❌ Database schema initialization error:', error.message);
  }
}

// ==================== ROUTES MOUNTING ====================

const registerRoutes = require('./routes/register');
const loginRoutes = require('./routes/login');
const profileRoutes = require('./routes/profile');
const matchesRoutes = require('./routes/matches');
const messagesRoutes = require('./routes/messages');
const sessionsRoutes = require('./routes/sessions');
const reviewsRoutes = require('./routes/reviews');
const notificationsRoutes = require('./routes/notifications');
const searchRoutes = require('./routes/search');
const adminRoutes = require('./routes/admin');
const contactRoutes = require('./routes/contact');
const dashboardRoutes = require('./routes/dashboard');

app.use('/api/users', registerRoutes);
app.use('/api/login', loginRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/matches', matchesRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/reviews', reviewsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Backward-compatible endpoints
app.get('/api/current-user', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ loggedIn: false });
  }
  res.json({
    loggedIn: true,
    userId: req.session.userId,
    name: req.session.userName,
    email: req.session.userEmail,
    isAdmin: req.session.isAdmin
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ==================== SOCKET.IO COLLABORATION HANDLERS ====================
io.on('connection', (socket) => {
  console.log('🔌 Client connected:', socket.id);

  // User joins their private notifications/direct messages room
  socket.on('join_user', (userId) => {
    socket.join(`user_${userId}`);
    console.log(`👤 User joined room: user_${userId}`);
  });

  // User joins a collaborative session workspace room
  socket.on('join_session', (sessionId) => {
    socket.join(`session_${sessionId}`);
    console.log(`📅 Joined collaborative session room: session_${sessionId}`);
  });

  // Real-time notepad updates sync
  socket.on('note_update', (data) => {
    // data: { sessionId, notes }
    socket.to(`session_${data.sessionId}`).emit('note_update', data.notes);
  });

  // Real-time task checklist updates sync
  socket.on('tasks_update', (data) => {
    // data: { sessionId, tasks }
    socket.to(`session_${data.sessionId}`).emit('tasks_update', data.tasks);
  });

  socket.on('disconnect', () => {
    console.log('🔌 Client disconnected:', socket.id);
  });
});

// ==================== ERROR HANDLING ====================
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  console.error('❌ Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ==================== SERVER START ====================
initializeDatabase().then(() => {
  server.listen(PORT, () => {
    console.log(`🚀 Skillora Server running on http://localhost:${PORT}`);
  });
});

module.exports = app;