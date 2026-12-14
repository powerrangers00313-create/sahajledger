# SahajLedger — Cloud Deployment & Mobile Installation Guide

Follow this guide to host **SahajLedger** online (with HTTPS + MySQL) so you can install and use it on your phone **24/7 on mobile data with zero laptop dependency**.

---

## Step 1: Push Your Code to GitHub
1. Create a free private repository on [GitHub](https://github.com) (e.g. `sahajledger`).
2. From `c:\sahajledger`, push the code (excluding `.env` and `node_modules`):
   ```powershell
   cd c:\sahajledger
   git init
   git add .
   git commit -m "Initial SahajLedger release"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USERNAME>/sahajledger.git
   git push -u origin main
   ```

*(Make sure `backend/.env` is NOT committed—add a `.gitignore` with `node_modules/`, `dist/`, `.env`.)*

---

## Step 2: Deploy All-in-One on Railway (Recommended)
Railway hosts **MySQL + Node.js Backend + Built Frontend** together on one HTTPS domain (so login cookies work seamlessly on mobile).

1. Sign up at [railway.app](https://railway.app) and click **New Project**.
2. Click **Add Database → MySQL**.
   - Once provisioned, open the MySQL service → **Variables** → copy `MYSQL_URL` (looks like `mysql://root:...@...rlwy.net:PORT/railway`).
3. Click **+ New → GitHub Repo** and select your `sahajledger` repository.
4. Open the new service's **Settings** and configure:
   - **Build Command:**
     ```bash
     cd frontend && npm install && npm run build && cd ../backend && npm install && npx prisma generate && npm run build
     ```
   - **Start Command:**
     ```bash
     cd backend && npx prisma migrate deploy && npm run start
     ```
5. Open the service's **Variables** tab and add:
   - `DATABASE_URL` = *(paste your Railway `MYSQL_URL`)*
   - `JWT_SECRET` = *(a long random 32+ character string)*
   - `NODE_ENV` = `production`
   - `FRONTEND_URL` = `https://<your-app>.up.railway.app`
   - `PORT` = `4000`
6. Click **Networking → Generate Domain** to get your live HTTPS URL (e.g. `https://sahajledger-production.up.railway.app`).
7. **Seed your initial collector account & group** (run once from Railway's service shell or locally pointing `DATABASE_URL` to Railway):
   ```bash
   cd backend && npm run prisma:seed
   ```
   - Default login: `collector@sahajledger.in` / `Collector@123` (immediately change your password in **Settings**!).

---

## Step 3: Install SahajLedger on Your Mobile Phone (PWA)

### On Android (Chrome)
1. Open **Google Chrome** on your phone and go to your live HTTPS URL (`https://sahajledger-production.up.railway.app`).
2. Log in with your collector account.
3. Tap the **⋮** menu (top right) → **"Install app"** or **"Add to Home screen"**.
4. Tap **Install**. SahajLedger now appears on your home screen with its own icon and opens full-screen like a native app!

### On iPhone (Safari)
1. Open **Safari** on your iPhone and go to your live HTTPS URL.
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **"Add to Home Screen"** → **Add**.

---

## Alternative: Quick Wi-Fi Testing From Your Laptop (Before Cloud Hosting)
If you want to preview on your phone over home Wi-Fi right now:
1. Run `ipconfig` in PowerShell to find your laptop's IPv4 Address (e.g. `192.168.1.15`).
2. Start backend (`cd c:\sahajledger\backend; npm.cmd run dev`) and frontend (`cd c:\sahajledger\frontend; npm.cmd run dev`).
3. On your phone (connected to the same Wi-Fi), open `http://192.168.1.15:5173`.
