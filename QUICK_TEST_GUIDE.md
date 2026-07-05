# Quick Test Guide - Session Management

## ✅ Step-by-Step Testing

### **Step 1: Start the Server**
```bash
cd c:\Users\nagar\OneDrive\Desktop\skillpair
node server.js
```

**Expected Output:**
```
✅ Connected to MySQL Database
🚀 SkillSwap Server running on http://localhost:3000
✅ Sessions table created/exists
```

### **Step 2: Open Browser and Visit Home**
```
http://localhost:3000/
```

You should see the home page with:
- Logo (skillora/skillswap)
- Navigation links
- **"Login" and "Register" buttons in top right**

### **Step 3: Click "Register" Button**
```
http://localhost:3000/register.html
```

You should see:
- Registration form with fields:
  - Full Name
  - Email
  - Password
  - Confirm Password
  - Role (dropdown)
  - Terms checkbox
- "Create Account" button

### **Step 4: Fill Registration Form**

Example:
```
Full Name: John Doe
Email: john@example.com
Password: Test123456
Confirm: Test123456
Role: Student
Skills to Teach: JavaScript, Python
Skills to Learn: Data Science
```

### **Step 5: Click "Create Account"**

**What happens:**
1. Shows loading spinner
2. Sends OTP to your email: john@example.com
3. Opens "Verify Your Email" modal

### **Step 6: Enter OTP**

Check your email for 6-digit OTP and enter it in the modal.

### **Step 7: Click "Verify OTP"**

**Expected Results:**
✅ Shows success popup "Account Created Successfully"
✅ Shows "Redirecting to Dashboard..."
✅ Automatically redirects to dashboard

### **Step 8: Check Navbar**

**MOST IMPORTANT - Navbar should now show:**
- ❌ ~~"Register" button is GONE~~
- ✅ **User's name: "John Doe"** (with first letter avatar "J")
- ✅ **Dropdown arrow (▼)**

### **Step 9: Click on "John Doe" Username**

**Expected:**
- Opens dropdown menu with 4 options:
  - Dashboard
  - My Profile
  - Messages
  - ─────────
  - Logout

### **Step 10: Click "Dashboard" or Username**

**Expected:**
- Navigate to dashboard.html
- Still see "John Doe" in navbar

### **Step 11: Refresh Page (Ctrl+R)**

**Expected:**
- Page reloads
- **"John Doe" still appears in navbar**
- Session persists!

### **Step 12: Test Logout**

1. Click "John Doe" in navbar
2. Click "Logout" in dropdown menu

**Expected:**
- Redirected to home page
- Navbar shows "Login" and "Register" buttons again
- Session destroyed

### **Step 13: Close Browser Completely**

Close the entire browser window.

### **Step 14: Reopen Browser and Visit**
```
http://localhost:3000/
```

**Expected:**
- Navbar still shows "Login" and "Register" buttons
- Session was destroyed by logout ✅

---

## 🎯 Key Features to Verify

| Feature | How to Test | Expected Result |
|---------|------------|-----------------|
| Register | Fill form → Verify OTP | Redirected to dashboard, name in navbar |
| Navbar Shows Name | Complete registration | "John Doe" appears instead of Register button |
| Click Username | Click on "John Doe" | Dropdown menu appears |
| Go to Dashboard | Click "John Doe" or "Dashboard" in dropdown | Navigate to dashboard.html |
| Session Persists | Refresh page after login | Still logged in, name visible |
| Logout | Click "Logout" in dropdown | Redirected to home, Register button returns |
| Browser Close | Close & reopen browser | Should show Register button (after logout) |

---

## 📱 Mobile Testing

### Test on Mobile View (F12 → Toggle device toolbar)

**Breakpoint < 991px:**
- Navbar hamburger menu appears (≡)
- Username hidden (shows hamburger instead)
- Click hamburger to see menu

**After clicking hamburger:**
- Shows all nav links
- Shows all auth buttons (Login/Register) if not logged in
- Shows user profile if logged in

---

## 🐛 Troubleshooting

### Problem: Navbar still shows "Register" button after registering
**Solution:**
1. Open browser DevTools (F12)
2. Check Console tab for errors
3. Try refreshing page (Ctrl+R)
4. Check that /api/users/check-session returns correct data

### Problem: Redirect to dashboard doesn't happen
**Solution:**
1. Check that OTP was entered correctly
2. Check that email is valid
3. Look at Server console for errors
4. Try again with different email

### Problem: Dropdown menu doesn't appear
**Solution:**
1. Refresh page (Ctrl+R)
2. Try clicking username again
3. Check browser console for JavaScript errors

### Problem: Session doesn't persist after refresh
**Solution:**
1. Ensure MySQL is running
2. Check that sessions table exists in database
3. Check server console for connection errors
4. Try logging out and logging in again

### Problem: Can't register - "Email already exists"
**Solution:**
1. Use a different email address
2. Check that email isn't already registered in database
3. Use format: name+timestamp@example.com (e.g., john+1@test.com)

---

## ✅ Full Test Checklist

- [ ] Server starts without errors
- [ ] Home page loads
- [ ] Navbar shows Login and Register buttons
- [ ] Register page loads
- [ ] Can fill registration form
- [ ] OTP is sent to email
- [ ] OTP modal appears
- [ ] Can enter OTP and verify
- [ ] Redirected to dashboard
- [ ] **Navbar shows user's name**
- [ ] Clicking name opens dropdown
- [ ] Can navigate to dashboard from dropdown
- [ ] **Session persists after page refresh**
- [ ] Can logout from dropdown
- [ ] Navbar shows Register button after logout
- [ ] Can register another account
- [ ] Mobile hamburger menu works

---

## 🎉 Success Indicators

✅ **After Registration, Navbar shows:**
- Your name (e.g., "John Doe")
- Avatar with first letter (e.g., "J")
- Dropdown arrow

✅ **Dropdown Menu has:**
- Dashboard
- My Profile
- Messages
- Logout

✅ **After Logout:**
- Navbar reverts to showing Login and Register buttons
- Session destroyed

✅ **After Page Refresh:**
- Session persists if logged in
- Session removed if logged out

---

## 📊 API Calls Made Behind the Scenes

### On Page Load (Navbar Check)
```
GET /api/users/check-session
↓
Returns: { loggedIn: true, user: {...} }
↓
Navbar shows username
```

### During Registration
```
POST /api/users/send-otp
↓
POST /api/users/verify-otp
↓
SESSION CREATED: req.session.userId = ...
↓
Returns user data and redirects
```

### On Logout
```
POST /api/users/logout
↓
SESSION DESTROYED
↓
Redirects to home
```

---

## 🎓 What's Happening Under the Hood

1. **Session Storage:** MySQL database stores session data
2. **Session Cookie:** Browser sends `skillswap_session` cookie with each request
3. **Session Duration:** 7 days (604,800,000 milliseconds)
4. **User Data:** Stored in `req.session` on server
5. **Frontend Storage:** Also stored in `sessionStorage` for quick access

---

## 💡 Tips

- Each registration creates a new user in database
- Sessions are unique per browser/device
- Clearing browser cookies will destroy session
- Server restart will destroy all active sessions (in-memory part, but MySQL will restore)
- OTP expires after 5 minutes if not used

---

**Your session management system is now ready! Test it out! 🚀**

Last Updated: 2026-06-19
