const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const nodemailer = require('nodemailer');

const router = express.Router();
const otpStore = new Map();

// ==================== NODEMAILER SETUP ====================
// Create transporter ONCE at the top level
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: "skillswap333@gmail.com",
    pass: "iika zcvc nymj swng" // Replace with your NEW app password from Google
  },
  tls: {
    rejectUnauthorized: false
  }
});

// ==================== VERIFY LOGIN OTP (for existing users) ====================
router.post('/verify-login-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    const record = otpStore.get(email);
    if (!record) {
      return res.status(400).json({ error: 'No OTP found for this email or it expired' });
    }

    if (record.expires < Date.now()) {
      otpStore.delete(email);
      return res.status(400).json({ error: 'OTP expired' });
    }

    if (record.otp !== otp.toString()) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    const connection = await db.getConnection();
    const [users] = await connection.query('SELECT * FROM users WHERE email = ?', [email]);
    connection.release();

    if (!users || users.length === 0) {
      otpStore.delete(email);
      return res.status(404).json({ error: 'User not found. Please register first.' });
    }

    const user = users[0];

    // Create session for existing user
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.userEmail = user.email;

    otpStore.delete(email);

    res.status(200).json({
      message: 'OTP verified, login successful',
      user_id: user.id,
      name: user.name,
      email: user.email,
      sessionCreated: true
    });
  } catch (error) {
    console.error('❌ Verify login OTP error:', error);
    res.status(500).json({ error: 'Failed to verify OTP for login' });
  }
});

// Verify transporter on startup
transporter.verify((error, success) => {
  if (error) {
    console.error('❌ Email transporter verification failed:', error.message);
    console.error('⚠️  Please check your Gmail app password');
    console.error('⚠️  Generate a new app password at: https://myaccount.google.com/apppasswords');
  } else {
    console.log('✅ Email transporter verified successfully');
  }
});

// ==================== INITIALIZE DATABASE TABLES ====================
async function initializeTables() {
  try {
    const connection = await db.getConnection();

    // Create users table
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Users table created/exists');

    // Create skill_exchange_requests table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS skill_exchange_requests (
        id INT AUTO_INCREMENT PRIMARY KEY,
        from_user_id INT NOT NULL,
        to_user_id INT NOT NULL,
        message TEXT,
        status ENUM('pending', 'accepted', 'rejected') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Skill exchange requests table created/exists');

    // Create sessions table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user1_id INT NOT NULL,
        user2_id INT NOT NULL,
        session_date DATE NOT NULL,
        session_time TIME NOT NULL,
        topic VARCHAR(255),
        platform VARCHAR(50),
        status VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user1_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (user2_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Sessions table created/exists');

    // Create reviews table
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
        FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('✅ Reviews table created/exists');

    connection.release();
  } catch (error) {
    console.error('❌ Database initialization error:', error.message);
  }
}

initializeTables();

// ==================== SEND OTP ====================
router.post('/send-otp', async (req, res) => {
  try {
    console.log('[/api/users/send-otp] request body:', req.body);
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Store OTP with 5 minute expiry
    otpStore.set(email, { otp, expires: Date.now() + 5 * 60 * 1000 });

    console.log(`📧 Sending OTP ${otp} to ${email}`);

    // Send email
    const mailOptions = {
      from: '"SkillSwap" <skillswap333@gmail.com>',
      to: email,
      subject: 'Your SkillSwap Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #050816; color: white; border-radius: 10px;">
          <h1 style="background: linear-gradient(90deg, #7c3aed, #00e5ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">SkillSwap</h1>
          <h2>Verify Your Email</h2>
          <p>Your verification code is:</p>
          <div style="font-size: 36px; font-weight: bold; padding: 20px; background: rgba(255,255,255,0.1); border-radius: 10px; text-align: center; letter-spacing: 10px;">
            ${otp}
          </div>
          <p style="color: #999; margin-top: 20px;">This code will expire in 5 minutes.</p>
          <hr style="border-color: rgba(255,255,255,0.1);">
          <p style="color: #666; font-size: 12px;">If you didn't request this, please ignore this email.</p>
        </div>
      `,
      text: `Your SkillSwap verification code is ${otp}. It expires in 5 minutes.`
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent successfully:', info.messageId);

    res.status(200).json({ 
      message: 'OTP sent to email',
      email: email
    });

  } catch (error) {
    console.error('❌ Send OTP error:', error);
    
    let errorMessage = 'Failed to send OTP';
    if (error.code === 'EAUTH') {
      errorMessage = 'Email authentication failed. Please check your Gmail app password.';
    } else if (error.code === 'ESOCKET') {
      errorMessage = 'Network error. Please check your internet connection.';
    } else if (error.responseCode === 535) {
      errorMessage = 'Invalid email credentials. Please update the app password.';
    }

    res.status(500).json({ 
      error: errorMessage,
      code: error.code || 'UNKNOWN',
      details: error.response || error.message
    });
  }
});

// ==================== VERIFY OTP & REGISTER ====================
router.post('/verify-otp', async (req, res) => {
  try {
    const { name, email, password, skills_teach, skills_learn, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    const record = otpStore.get(email);
    if (!record) {
      return res.status(400).json({ error: 'No OTP found for this email or it expired' });
    }

    if (record.expires < Date.now()) {
      otpStore.delete(email);
      return res.status(400).json({ error: 'OTP expired' });
    }

    if (record.otp !== otp.toString()) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    if (!name || !password) {
      return res.status(400).json({ error: 'Name and password are required' });
    }

    const connection = await db.getConnection();

    // Check if user already exists
    const [existingUser] = await connection.query('SELECT * FROM users WHERE email = ?', [email]);
    if (existingUser.length > 0) {
      connection.release();
      otpStore.delete(email);
      return res.status(409).json({ error: 'User with this email already exists' });
    }

    const [result] = await connection.query(
      'INSERT INTO users (name, email, password, skills_teach, skills_learn, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [name, email, password, skills_teach || '', skills_learn || '']
    );

    const userId = result.insertId;
    connection.release();
    otpStore.delete(email);

    // Create session
    req.session.userId = userId;
    req.session.userName = name;
    req.session.userEmail = email;

    res.status(201).json({ 
      message: 'User registered successfully', 
      user_id: userId,
      name,
      email,
      sessionCreated: true
    });
  } catch (error) {
    console.error('❌ Verify OTP error:', error);
    res.status(500).json({ error: 'Failed to verify OTP and register user' });
  }
});

// ==================== REGISTER USER (Direct - without OTP) ====================
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, skills_teach, skills_learn } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const connection = await db.getConnection();

    const [existingUser] = await connection.query('SELECT * FROM users WHERE email = ?', [email]);
    if (existingUser.length > 0) {
      connection.release();
      return res.status(409).json({ error: 'User with this email already exists' });
    }

    const [result] = await connection.query(
      'INSERT INTO users (name, email, password, skills_teach, skills_learn, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [name, email, password, skills_teach || '', skills_learn || '']
    );

    const userId = result.insertId;
    connection.release();

    // Create session
    req.session.userId = userId;
    req.session.userName = name;
    req.session.userEmail = email;

    res.status(201).json({
      message: 'User registered successfully',
      user_id: userId,
      name,
      email,
      sessionCreated: true
    });
  } catch (error) {
    console.error('❌ Register error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== LOGIN USER ====================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const connection = await db.getConnection();
    const [users] = await connection.query(
      'SELECT * FROM users WHERE email = ? AND password = ?',
      [email, password]
    );
    connection.release();

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = users[0];
    
    // Create session
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.userEmail = user.email;

    res.status(200).json({
      message: 'Login successful',
      user_id: user.id,
      name: user.name,
      email: user.email,
      skills_teach: user.skills_teach,
      skills_learn: user.skills_learn,
      rating: user.rating,
      sessionCreated: true
    });
  } catch (error) {
    console.error('❌ Login error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== CHECK SESSION ====================
router.get('/check-session', (req, res) => {
  if (req.session.userId) {
    return res.json({
      loggedIn: true,
      user: {
        id: req.session.userId,
        name: req.session.userName,
        email: req.session.userEmail
      }
    });
  }
  return res.json({ loggedIn: false });
});

// ==================== LOGOUT ====================
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to logout' });
    }
    res.json({ message: 'Logout successful' });
  });
});

// ==================== GET ALL USERS ====================
router.get('/all', async (req, res) => {
  try {
    const connection = await db.getConnection();
    const [users] = await connection.query(
      'SELECT id, name, email, skills_teach, skills_learn, rating, created_at FROM users ORDER BY rating DESC'
    );
    connection.release();

    res.status(200).json({ 
      message: 'Users fetched successfully',
      total: users.length,
      users 
    });
  } catch (error) {
    console.error('❌ Get users error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== GET USER BY ID ====================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({ error: 'Valid user ID is required' });
    }

    const connection = await db.getConnection();
    const [users] = await connection.query('SELECT * FROM users WHERE id = ?', [id]);
    connection.release();

    if (users.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.status(200).json({ 
      message: 'User fetched successfully',
      user: users[0] 
    });
  } catch (error) {
    console.error('❌ Get user error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== UPDATE USER PROFILE ====================
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, skills_teach, skills_learn, bio } = req.body;

    if (!id || isNaN(id)) {
      return res.status(400).json({ error: 'Valid user ID is required' });
    }

    const connection = await db.getConnection();

    const [userExists] = await connection.query('SELECT id FROM users WHERE id = ?', [id]);
    if (userExists.length === 0) {
      connection.release();
      return res.status(404).json({ error: 'User not found' });
    }

    await connection.query(
      'UPDATE users SET name = ?, skills_teach = ?, skills_learn = ?, bio = ? WHERE id = ?',
      [name || null, skills_teach || null, skills_learn || null, bio || null, id]
    );

    connection.release();

    res.status(200).json({ message: 'User profile updated successfully' });
  } catch (error) {
    console.error('❌ Update user error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== DELETE USER ====================
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({ error: 'Valid user ID is required' });
    }

    const connection = await db.getConnection();

    const [userExists] = await connection.query('SELECT id FROM users WHERE id = ?', [id]);
    if (userExists.length === 0) {
      connection.release();
      return res.status(404).json({ error: 'User not found' });
    }

    await connection.query('DELETE FROM users WHERE id = ?', [id]);
    connection.release();

    res.status(200).json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('❌ Delete user error:', error);
    res.status(500).json({ error: error.message });
  }
});


module.exports = router;