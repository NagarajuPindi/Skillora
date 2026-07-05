// routes/profile.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Ensure upload directories exist
const resumesDir = path.join(__dirname, '../uploads/resumes');
const certificatesDir = path.join(__dirname, '../uploads/certificates');
const profilePicsDir = path.join(__dirname, '../uploads/profile_pics');

if (!fs.existsSync(resumesDir)) {
  fs.mkdirSync(resumesDir, { recursive: true });
}
if (!fs.existsSync(certificatesDir)) {
  fs.mkdirSync(certificatesDir, { recursive: true });
}
if (!fs.existsSync(profilePicsDir)) {
  fs.mkdirSync(profilePicsDir, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'resume') {
      cb(null, resumesDir);
    } else if (file.fieldname === 'certificate') {
      cb(null, certificatesDir);
    } else if (file.fieldname === 'profile_pic') {
      cb(null, profilePicsDir);
    } else {
      cb(new Error('Invalid fieldname'), null);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const filetypes = /pdf|doc|docx|png|jpeg|jpg/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    if (extname) {
      return cb(null, true);
    }
    cb(new Error('Error: Only PDFs, DOCs, and image files are allowed!'));
  }
});

// ==================== GET USER PROFILE ====================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Fetch user core details
    const [users] = await db.query(
      'SELECT id, name, email, skills_teach, skills_learn, bio, rating, created_at FROM users WHERE id = ?',
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'User profile not found' });
    }

    const user = users[0];

    // Fetch profile extensions
    const [profiles] = await db.query('SELECT * FROM profiles WHERE user_id = ?', [id]);
    
    let profileData = {
      bio: user.bio || '',
      skills_teach: user.skills_teach || '',
      skills_learn: user.skills_learn || '',
      availability: '{}',
      resume_url: '',
      certificate_url: '',
      portfolio_url: '',
      ai_score: 0,
      linkedin_url: '',
      github_url: '',
      twitter_url: '',
      certifications: '',
      aadhaar_number: '',
      age: '',
      gender: '',
      occupation: '',
      profile_pic_url: ''
    };

    if (profiles.length > 0) {
      profileData = { ...profileData, ...profiles[0] };
    } else {
      // Create empty profile extension entry for consistency
      await db.query(
        'INSERT INTO profiles (user_id, bio, skills_teach, skills_learn) VALUES (?, ?, ?, ?)',
        [user.id, user.bio || '', user.skills_teach || '', user.skills_learn || '']
      );
    }

    // Fetch real statistics
    const [matchesRes] = await db.query(
      "SELECT COUNT(*) as count FROM matches WHERE (user1_id = ? OR user2_id = ?) AND status = 'accepted'",
      [id, id]
    );
    const [sessionsRes] = await db.query(
      "SELECT COUNT(*) as count FROM sessions WHERE (user1_id = ? OR user2_id = ?) AND status = 'completed'",
      [id, id]
    );
    const [reviewsRes] = await db.query(
      "SELECT COUNT(*) as count FROM reviews WHERE to_user_id = ?",
      [id]
    );

    const matchesCount = matchesRes[0]?.count || 0;
    const sessionsCount = sessionsRes[0]?.count || 0;
    const reviewsCount = reviewsRes[0]?.count || 0;

    // Combine user and profile extension data
    const completeProfile = {
      id: user.id,
      name: user.name,
      email: user.email,
      rating: parseFloat(user.rating || '0'),
      bio: profileData.bio || user.bio || '',
      skills_teach: profileData.skills_teach || user.skills_teach || '',
      skills_learn: profileData.skills_learn || user.skills_learn || '',
      availability: profileData.availability ? JSON.parse(profileData.availability) : {},
      resume_url: profileData.resume_url || '',
      certificate_url: profileData.certificate_url || '',
      portfolio_url: profileData.portfolio_url || '',
      ai_score: profileData.ai_score || 0,
      linkedin_url: profileData.linkedin_url || '',
      github_url: profileData.github_url || '',
      twitter_url: profileData.twitter_url || '',
      certifications: profileData.certifications || '',
      aadhaar_number: profileData.aadhaar_number || '',
      age: profileData.age || '',
      gender: profileData.gender || '',
      occupation: profileData.occupation || '',
      profile_pic_url: profileData.profile_pic_url || '',
      matches_count: matchesCount,
      sessions_count: sessionsCount,
      reviews_count: reviewsCount
    };

    res.status(200).json({ profile: completeProfile });
  } catch (error) {
    console.error('❌ Get profile error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== UPDATE USER PROFILE ====================
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Safety check: ensure users can only update their own profile
    if (parseInt(id) !== req.session.userId) {
      return res.status(403).json({ error: 'Forbidden. You can only update your own profile.' });
    }

    const { name, bio, skills_teach, skills_learn, availability, portfolio_url, linkedin_url, github_url, twitter_url, certifications, aadhaar_number, age, gender, occupation } = req.body;

    // Update core user table
    await db.query(
      'UPDATE users SET name = ?, bio = ?, skills_teach = ?, skills_learn = ? WHERE id = ?',
      [name, bio, skills_teach, skills_learn, id]
    );

    // Parse availability to JSON string
    const availStr = typeof availability === 'object' ? JSON.stringify(availability) : availability || '{}';

    // Calculate a mock AI Profile Score based on description fullness
    let aiScore = 20; // baseline
    if (bio && bio.length > 50) aiScore += 30;
    if (skills_teach && skills_teach.split(',').length >= 2) aiScore += 25;
    if (skills_learn && skills_learn.split(',').length >= 2) aiScore += 25;
    if (linkedin_url) aiScore += 5;
    if (github_url) aiScore += 5;

    // Update profile details (insert if not exist)
    const [profileExists] = await db.query('SELECT user_id FROM profiles WHERE user_id = ?', [id]);
    
    if (profileExists.length > 0) {
      await db.query(
        'UPDATE profiles SET bio = ?, skills_teach = ?, skills_learn = ?, availability = ?, portfolio_url = ?, linkedin_url = ?, github_url = ?, twitter_url = ?, certifications = ?, aadhaar_number = ?, age = ?, gender = ?, occupation = ?, ai_score = ? WHERE user_id = ?',
        [bio, skills_teach, skills_learn, availStr, portfolio_url || null, linkedin_url || null, github_url || null, twitter_url || null, certifications || null, aadhaar_number || null, age ? parseInt(age) : null, gender || null, occupation || null, aiScore, id]
      );
    } else {
      await db.query(
        'INSERT INTO profiles (user_id, bio, skills_teach, skills_learn, availability, portfolio_url, linkedin_url, github_url, twitter_url, certifications, aadhaar_number, age, gender, occupation, ai_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, bio, skills_teach, skills_learn, availStr, portfolio_url || null, linkedin_url || null, github_url || null, twitter_url || null, certifications || null, aadhaar_number || null, age ? parseInt(age) : null, gender || null, occupation || null, aiScore]
      );
    }

    // Refresh session data
    req.session.userName = name;

    res.status(200).json({ message: 'Profile updated successfully', ai_score: aiScore });
  } catch (error) {
    console.error('❌ Update profile error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== UPLOAD PORTFOLIO FILE (RESUME / CERTIFICATE) ====================
router.post('/upload', authMiddleware, upload.fields([{ name: 'resume', maxCount: 1 }, { name: 'certificate', maxCount: 1 }, { name: 'profile_pic', maxCount: 1 }]), async (req, res) => {
  try {
    const userId = req.session.userId;
    const files = req.files;

    let updateField = '';
    let fileUrl = '';

    if (files.resume && files.resume[0]) {
      updateField = 'resume_url';
      fileUrl = '/uploads/resumes/' + files.resume[0].filename;
    } else if (files.certificate && files.certificate[0]) {
      updateField = 'certificate_url';
      fileUrl = '/uploads/certificates/' + files.certificate[0].filename;
    } else if (files.profile_pic && files.profile_pic[0]) {
      updateField = 'profile_pic_url';
      fileUrl = '/uploads/profile_pics/' + files.profile_pic[0].filename;
    } else {
      return res.status(400).json({ error: 'No valid file uploaded' });
    }

    // Make sure profile entry exists
    const [profileExists] = await db.query('SELECT user_id FROM profiles WHERE user_id = ?', [userId]);
    if (profileExists.length === 0) {
      await db.query('INSERT INTO profiles (user_id) VALUES (?)', [userId]);
    }

    // Update file path in profiles
    await db.query(`UPDATE profiles SET ${updateField} = ? WHERE user_id = ?`, [fileUrl, userId]);

    res.status(200).json({ 
      message: 'File uploaded successfully',
      fileUrl: fileUrl,
      type: updateField === 'resume_url' ? 'resume' : (updateField === 'certificate_url' ? 'certificate' : 'profile_pic')
    });
  } catch (error) {
    console.error('❌ File upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
