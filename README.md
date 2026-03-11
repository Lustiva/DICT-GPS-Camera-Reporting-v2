# DICT GPS Camera Reporting System

A full-stack application for capturing and reporting GPS-tagged photos.

## Tech Stack
- **Frontend**: React (Vite) + Tailwind CSS
- **Backend**: Node.js + Express
- **Database**: MySQL (via XAMPP)

---

## Prerequisites

Before you begin, make sure you have these installed:

| Software | Version | Download |
|----------|---------|----------|
| Node.js | v18+ (v20+ recommended) | https://nodejs.org |
| XAMPP | Latest | https://www.apachefriends.org |
| Git | Latest | https://git-scm.com |

**Verify installation:**
```bash
node -v    # Should show v18.x.x or higher
npm -v     # Should show 9.x.x or higher
git --version
```

---

## 🚀 Quick Start Guide

### Step 1: Clone the Repository
```bash
git clone <your-repo-url>
cd DICT-PROJECT-v3
```

### Step 2: Database Setup
1. Open **XAMPP Control Panel**
2. Start **Apache** and **MySQL**
3. Open **phpMyAdmin**: http://localhost/phpmyadmin
4. Create a new database:
   - Name: **`gps_camera_db`**
   - Collation: `utf8mb4_unicode_ci`
5. Select the database → **Import** tab
6. Choose file: **`database.sql`** (from project root)
7. Click **Go**

### Step 3: Backend Setup
```bash
cd server
npm install
```

Create your environment file:
- **Windows (PowerShell):**
  ```powershell
  copy .env.example .env
  ```
- **Mac/Linux:**
  ```bash
  cp .env.example .env
  ```

Seed the database (creates test accounts):
```bash
npm run seed
```

Start the backend:
```bash
npm run dev
```
✅ Server runs on: **http://localhost:4000**

### Step 4: Frontend Setup
Open a **new terminal**:
```bash
cd frontend
npm install
```

Create your environment file:
- **Windows (PowerShell):**
  ```powershell
  copy .env.example .env
  ```
- **Mac/Linux:**
  ```bash
  cp .env.example .env
  ```

Start the frontend:
```bash
npm run dev
```
✅ App runs on: **http://localhost:5173**

---

## 🔑 Default Login Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@dict.local` | `Admin123!` |
| Employee | `employee@dict.local` | `Employee123!` |

---

## 📁 Project Structure

```
DICT-PROJECT-v3/
├── database.sql          # MySQL schema (import this first!)
├── README.md             # This file
├── frontend/             # React app
│   ├── .env.example      # Frontend environment template
│   └── src/
└── server/               # Node.js API
    ├── .env.example      # Backend environment template
    ├── uploads/          # Uploaded images (auto-created)
    └── src/
```

---

## ⚙️ Environment Variables

### Backend (`server/.env`)
| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `4000` |
| `DB_HOST` | MySQL host | `localhost` |
| `DB_USER` | MySQL username | `root` |
| `DB_PASSWORD` | MySQL password | *(empty)* |
| `DB_NAME` | Database name | `gps_camera_db` |
| `JWT_SECRET` | Token signing key | `replace_with_long_secret` |
| `SMTP_HOST` | Email server | `smtp.gmail.com` |
| `SMTP_USER` | Email address | *(your email)* |
| `SMTP_PASS` | Email app password | *(your app password)* |

### Frontend (`frontend/.env`)
| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Backend API URL | `http://localhost:4000` |

---

## 🛠 Troubleshooting

### "EADDRINUSE: address already in use 0.0.0.0:4000"
Another process is using port 4000. Fix:
```powershell
# Find the process
netstat -ano | findstr :4000

# Kill it (replace 12345 with actual PID)
taskkill /PID 12345 /F
```

### "Access denied for user 'root'@'localhost'"
Your MySQL has a password set. Update `server/.env`:
```env
DB_PASSWORD=your_mysql_password
```

### "CORS blocked" or Network Error on Login
Make sure:
1. Backend is running (`npm run dev` in `server/`)
2. Frontend `.env` has correct API URL:
   ```env
   VITE_API_BASE_URL=http://localhost:4000
   ```

### Email verification not working
You need a Gmail App Password:
1. Go to: https://myaccount.google.com/apppasswords
2. Generate a new app password
3. Add to `server/.env`:
   ```env
   SMTP_USER=your-email@gmail.com
   SMTP_PASS=your-16-char-app-password
   ```

### Frontend can't connect to backend on LAN
If testing on another device (phone/tablet):
1. Find your PC's IP: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
2. Update `frontend/.env`:
   ```env
   VITE_API_BASE_URL=http://192.168.x.x:4000
   ```
3. Restart frontend: `npm run dev`

---

## 🔄 Daily Development Workflow

1. Start XAMPP (MySQL + Apache)
2. Terminal 1 - Backend:
   ```bash
   cd server && npm run dev
   ```
3. Terminal 2 - Frontend:
   ```bash
   cd frontend && npm run dev
   ```
4. Open http://localhost:5173

---

## 📞 Need Help?

If you encounter issues not covered here, share:
1. The **full error message** from your terminal
2. Which step you were on
3. Your Node version (`node -v`)
