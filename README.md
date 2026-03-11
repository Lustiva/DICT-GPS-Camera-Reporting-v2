# DICT GPS Camera Reporting System

A full-stack application for capturing and reporting GPS-tagged photos.

## Tech Stack
- **Frontend**: React (Vite) + Tailwind CSS
- **Backend**: Node.js + Express
- **Database**: MySQL (via XAMPP)

## Prerequisites
1. **Node.js** (v18 or higher)
2. **XAMPP** (for MySQL & Apache)
3. **Git**

---

## 🚀 Setup Guide (Step-by-Step)

### 1. Database Setup
1. Start **Apache** and **MySQL** in XAMPP Control Panel.
2. Open **phpMyAdmin** (usually http://localhost/phpmyadmin).
3. Create a new database named **`gps_camera_db`**.
   - Collation: `utf8mb4_unicode_ci`
4. Select the new database.
5. Go to the **Import** tab.
6. Choose the file **`database.sql`** from the root of this project.
7. Click **Go** to create the tables.

### 2. Backend Setup
1. Open a terminal in the `server` folder:
   ```bash
   cd server
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables:
   - Copy `.env.example` to a new file named `.env`:
     ```bash
     cp .env.example .env
     ```
   - Open `.env` and update the values if needed (e.g., if you have a MySQL password).
   - **Important**: For email features to work, add your Gmail App Password in `SMTP_PASS`.

4. Seed the database (creates Admin & Employee accounts):
   ```bash
   npm run seed
   ```
5. Start the backend server:
   ```bash
   npm run dev
   ```
   - Server runs on: `http://localhost:4000`

### 3. Frontend Setup
1. Open a new terminal in the `frontend` folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the React app:
   ```bash
   npm run dev
   ```
   - App runs on: `http://localhost:5173`

---

## 🔑 Default Login Credentials

**Admin Account:**
- Email: `admin@dict.local`
- Password: `Admin123!`

**Employee Account:**
- Email: `employee@dict.local`
- Password: `Employee123!`

---

## 🛠 Troubleshooting

- **Database Connection Error**: Check `server/.env` and ensure `DB_USER` and `DB_PASSWORD` match your XAMPP MySQL settings (default is `root` with no password).
- **Email Sending Failed**: Ensure you are using a **Gmail App Password** (not your login password) in `SMTP_PASS`.
- **CORS Errors**: Ensure the frontend URL (`http://localhost:5173`) is listed in `FRONTEND_ORIGINS` in `server/.env`.
