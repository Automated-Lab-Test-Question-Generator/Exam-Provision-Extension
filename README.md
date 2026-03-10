# Lab Test Randomizer

A full-stack web application for conducting randomized lab tests. Built with React (Vite) + Node.js (Express) + SQLite.

---

## Project Structure

```
lab-test-randomizer/
├── frontend/        # React + Vite app
├── backend/         # Node.js + Express API
├── package.json     # Root: runs both together via concurrently
└── README.md
```

---

## Prerequisites

- [Node.js](https://nodejs.org/) (v18 or above recommended)
- npm (comes with Node.js)

---

## Setup & Installation

### 1. Fork & Clone the repository

**First, fork the repo on GitHub:**
- Go to the original repo on GitHub
- Click **Fork** (top right) → this creates your own copy under your account

**Then clone your fork locally:**

```bash
git clone https://github.com/<your-username>/lab-test-randomizer.git
cd lab-test-randomizer
```

**Optional but recommended — add the original repo as `upstream`** so you can pull future updates:

```bash
git remote add upstream https://github.com/original-owner/lab-test-randomizer.git

# To pull latest changes from original repo later:
git fetch upstream
git merge upstream/main
```

### 2. Install dependencies (all 3 folders)

```bash
# Root (installs concurrently)
npm install

# Frontend
cd frontend && npm install && cd ..

# Backend
cd backend && npm install && cd ..
```

### 3. Configure environment variables

**Frontend** — create `frontend/.env`:

```env
# FRONTEND .env FILE (Used during 'npm run build' for the React app)

# This must match the backend's address.
VITE_REACT_APP_BASE_API_URL=http://<your-local-ip>:8000
```

**Backend** — create `backend/.env`:

```env
# BACKEND .env FILE (Used for local testing, accessed by other devices on the same Wi-Fi)

# 1. FRONTEND_URL: This is the address the client (React app) is loaded from.
#    It MUST match the 'origin' set in your server.js CORS configuration.
#    If you are loading the React app via your IP (e.g., on a phone), use your IP and the React port (default 5173).
FRONTEND_URL=http://<your-local-ip>:5173

# 2. PORT: The port your Node.js backend server will listen on.
PORT=8000
```

> **Finding your local IP:**
> - Windows: run `ipconfig` in cmd → look for IPv4 Address
> - Mac/Linux: run `ifconfig` or `ip a` → look for `inet` under your Wi-Fi interface

---

## Running the App

You need **two separate terminals** open at the same time.

**Terminal 1 — Start Backend:**
```bash
cd backend
npm start
```
Backend API will be running at `http://localhost:8000`

**Terminal 2 — Start Frontend:**
```bash
cd frontend
npm run dev
```
Frontend will be running at `http://localhost:5173`

> Open your browser at `http://localhost:5173` (or your local IP if accessing from another device on the same Wi-Fi).

---

## Contributing — Feature Branch Workflow

To add a new feature or fix, **never push directly to `main`**. Use a feature branch:

```bash
# 1. Make sure you're on main and up to date
git checkout main
git pull origin main

# 2. Create and switch to a new feature branch
git checkout -b feat/your-feature-name

# Example:
git checkout -b feat/add-timer-to-test

# 3. Make your changes, then stage and commit
git add .
git commit -m "feat: add countdown timer to student test view"

# 4. Push your branch to GitHub
git push origin feat/your-feature-name

# 5. Open a Pull Request on GitHub to merge into main
```

### Branch naming convention

| Type | Example |
|---|---|
| New feature | `feat/add-export-csv` |
| Bug fix | `fix/login-usn-validation` |
| Refactor | `refactor/cleanup-api-routes` |
| Docs | `docs/update-readme` |

---

## Notes

- TThe .db (SQLite database) file is included in the repo — no separate DB setup needed.
.env files are not committed. Each developer must create their own based on the format above.
Root npm install is still needed as it installs concurrently (used internally), but you don't need to use npm start.he `.db` (SQLite database) file is included in the repo — no separate DB setup needed.
- `.env` files are **not** committed. Each developer must create their own based on the format above.
- Root `npm install` is still needed as it installs `concurrently` (used internally), but you don't need to use `npm start`.
