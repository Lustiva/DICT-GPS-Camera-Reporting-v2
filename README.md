# 📸 DICT GPS Camera Reporting System

Welcome! This is a web application used for capturing and reporting GPS-tagged photos. It's built with React for the frontend (what you see) and Node.js for the backend (where the data is saved).

---

## 📥 What to Download (Prerequisites)

Before you start, you need to have a few things installed on your computer.

1. **Node.js (v18 or higher):** This runs the backend server and frontend tools.
   - 👉 Download here: [https://nodejs.org](https://nodejs.org)
2. **MongoDB Atlas Account:** This is where the database lives in the cloud.
   - 👉 Sign up for free here: [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)

To check if you installed Node.js correctly, open your terminal (or Command Prompt) and type:
```bash
node -v    # This should show a version number like v18.x.x or higher
npm -v     # This should show a version number like 9.x.x or higher
```

---

## 🚀 How to Run the System (Quick Start)

Follow these steps exactly to get the project running on your computer!

### Step 1: Download the Project
1. Go to the project's GitHub page.
2. Click the green **Code** button at the top right.
3. Select **Download ZIP**.
4. Once downloaded, **extract (unzip)** the folder.
5. Open your terminal, and navigate into the extracted folder:
```bash
cd path/to/DICT-PROJECT-v3
```

### Step 2: Set up your Database (MongoDB)
1. Log into your MongoDB Atlas account and create a **Free Cluster**.
2. Go to **Network Access** (on the left sidebar) and add your IP address. (You can also use `0.0.0.0/0` to allow access from anywhere while developing).
3. Go to **Database Access**, create a user (give it a username and password).
4. Go to **Database** (or Clusters), click **Connect**, choose **Drivers**, and copy the **Connection String**. It looks something like this:
   `mongodb+srv://<username>:<password>@cluster.mongodb.net/...`

### Step 3: Start the Backend (The Server)
The backend handles the data and talks to the database.

1. In your terminal, go into the server folder and install the required packages:
   ```bash
   cd server
   npm install
   ```
2. **Create the settings file (`.env`):**
   - Copy the file named `.env.example` and name the new copy `.env`.
   - Open this new `.env` file in your code editor.
   - Find the line that says `MONGODB_URI=` and paste the connection string you copied in Step 2. *(Don't forget to replace `<username>` and `<password>` with the ones you created!)*
3. **Create some demo data:** Run this command to create test accounts automatically:
   ```bash
   npm run seed:rbac
   ```
4. **Turn the server on:**
   ```bash
   npm run dev
   ```
   ✅ You should see a message saying the server is running on `http://localhost:4000`. Leave this terminal open!

### Step 4: Start the Frontend (The Website)
The frontend is the actual website you see and click on.

1. Open a **Brand New Terminal window** (keep the backend one running!).
2. Go into the frontend folder and install the packages:
   ```bash
   cd frontend
   npm install
   ```
3. **Create the settings file (`.env`):**
   - Copy `.env.example` and name the new copy `.env`. (You usually don't need to change anything inside this one for local development).
4. **Turn the website on:**
   ```bash
   npm run dev
   ```
   ✅ You should see a message saying the app is running. Open your browser and go to **http://localhost:5173**!

---

## 🔑 Default Login Accounts

Since you ran the demo data command in Step 3, you can log into the website using any of these test accounts:

| Who is this? | Email Address | Password |
|--------------|---------------|----------|
| **System Admin** | `admin@dict.local` | `Admin123!` |
| **Project Admin** (Learning Together) | `queen.learning@dict.local` | `ProjectAdmin123!` |
| **Project Admin** (Bayanihan Sim) | `coy.bayanihan@dict.local` | `ProjectAdmin123!` |
| **Regular Employee** | `employee@dict.local` | `Employee123!` |

---

## 🔄 Daily Routine

Once everything is set up, you only need to do this every time you want to work on the project:

1. **Start the Backend:** Open a terminal, type `cd server`, then `npm run dev`.
2. **Start the Frontend:** Open a second terminal, type `cd frontend`, then `npm run dev`.
3. Open your browser to **http://localhost:5173**.

---

## 🛠️ Common Problems & Fixes

**"MongoDB Connection Error" or App won't log in:**
- Did you put your real password in the `MONGODB_URI`? Make sure to remove the `<` and `>` brackets!
- Did you whitelist your IP address in MongoDB Atlas (Network Access)?

**"EADDRINUSE: address already in use 0.0.0.0:4000"**
- Something else is already running on port 4000. Close your other terminals or restart your computer if you can't find it.

**I can't receive email verifications:**
- You need a Gmail "App Password". Go to your Google Account > Security > 2-Step Verification > App Passwords. Generate one and put it in your `server/.env` file under `SMTP_PASS`.
