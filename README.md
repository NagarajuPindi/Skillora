# 🚀 Skillora — AI-Powered Peer-to-Peer Skill Exchange Platform

An AI-assisted full-stack skill exchange platform that connects learners and mentors to discover skills, match via AI recommendations, schedule 1-on-1 learning sessions, and collaborate in real time.

---

## 📌 Overview

Skillora solves the challenge of finding verified peer mentors and structured learning sessions in one unified workspace. Users can build skill profiles, upload resumes, search mentors by expertise, get AI-driven skill matches, book and manage sessions in dedicated session rooms, and exchange messages with real-time notifications.

---

## ✨ Core Features

- **Authentication & Role-Based Access:** User registration, secure session-based login/logout (`express-session`), and separate user and admin dashboards (`dashboard.html`, `admin-dashboard.html`).
- **User Profiles & Resume Management:** Editable learner/mentor profiles (`profile.html`, `mentor-profile.html`) with file upload support (`uploads/`) and skill tagging.
- **AI Skill Matching & Discovery:** Intelligent mentor-learner matching (`ai-matches.html`) alongside keyword and skill-based search (`search.html`).
- **Session Booking & Live Session Rooms:** End-to-end session scheduling, status management, and dedicated session workspaces (`sessions.html`, `session-room.html`).
- **Messaging, Notifications & Reviews:** Direct peer messaging (`messages.html`), activity/session alerts (`notifications.html`), and post-session ratings and feedback.

---

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+), modular navigation components (`navbar-loader.js`)
- **Backend:** Node.js, Express.js (RESTful API architecture)
- **Database:** MySQL (`db.js` connection pooling)
- **Middleware & Utilities:** `express-session`, file upload handling, custom authentication & validation middleware

---

## 📂 Project Architecture

```text
Skillora/
├── config/                  # Environment and application configuration
├── middleware/              # Authentication, session, and request validation
├── routes/                  # Modular REST API route handlers
├── services/                # Business logic, AI matching, and notification services
├── uploads/                 # User-uploaded resumes and profile assets
├── db.js                    # MySQL database connection setup
├── server.js                # Express server entry point
├── index.html               # Landing page
├── login.html / register.html
├── dashboard.html / admin-dashboard.html
├── profile.html / mentor-profile.html
├── search.html / ai-matches.html
├── sessions.html / session-room.html
├── messages.html / notifications.html / settings.html
└── package.json
