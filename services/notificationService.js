// services/notificationService.js
const db = require('../config/db');
const nodemailer = require('nodemailer');

// Reuse nodemailer SMTP credentials for email dispatch
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: "skillswap333@gmail.com",
    pass: "iika zcvc nymj swng"
  },
  tls: {
    rejectUnauthorized: false
  }
});

/**
 * Creates a notification in the database and triggers email alerts
 * @param {number} userId - ID of the user receiving the notification
 * @param {string} message - Notification text
 * @param {string} type - Notification category ('match', 'session', 'message', 'general')
 * @returns {Promise<boolean>}
 */
async function createNotification(userId, message, type = 'general') {
  try {
    // 1. Store in Database
    await db.query(
      'INSERT INTO notifications (user_id, message, type, is_read, created_at) VALUES (?, ?, ?, FALSE, NOW())',
      [userId, message, type]
    );

    // 2. Fetch User Email to send alert email (optional)
    const [userRows] = await db.query('SELECT email, name FROM users WHERE id = ?', [userId]);
    if (userRows.length > 0) {
      const user = userRows[0];
      sendNotificationEmail(user.email, user.name, message, type);
    }
    
    return true;
  } catch (error) {
    console.error('Error creating notification:', error);
    return false;
  }
}

/**
 * Dispatches notification emails asynchronously
 */
function sendNotificationEmail(email, name, message, type) {
  const mailOptions = {
    from: '"Skillora Notifications" <skillswap333@gmail.com>',
    to: email,
    subject: `Skillora Alert: New ${type.charAt(0).toUpperCase() + type.slice(1)} Update`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #050816; color: white; border-radius: 10px; border: 1px solid rgba(255,255,255,0.1);">
        <h1 style="background: linear-gradient(90deg, #7c3aed, #00e5ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">Skillora</h1>
        <h2>Hello ${name},</h2>
        <p style="font-size: 16px; line-height: 1.6;">You have a new notification on Skillora:</p>
        <div style="font-size: 18px; padding: 20px; background: rgba(255,255,255,0.06); border-radius: 10px; border-left: 4px solid #7c3aed; margin: 20px 0;">
          ${message}
        </div>
        <p style="color: #c7c7c7;">Log in to your dashboard to view the details.</p>
        <a href="http://localhost:3000/dashboard.html" style="display: inline-block; padding: 12px 25px; background: linear-gradient(90deg,#7c3aed,#00e5ff); color: white; text-decoration: none; border-radius: 30px; font-weight: bold; margin-top: 15px;">Go to Dashboard</a>
        <hr style="border-color: rgba(255,255,255,0.1); margin-top: 30px;">
        <p style="color: #666; font-size: 12px;">This is an automated email notification from Skillora. Learn. Teach. Grow.</p>
      </div>
    `
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.warn('⚠️ Email alert dispatch failed:', error.message);
    } else {
      console.log('✅ Email alert dispatched successfully to:', email);
    }
  });
}

module.exports = {
  createNotification
};
