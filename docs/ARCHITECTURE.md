# SahajLedger Architecture & Operations Guide

## 1. Stack
- **Frontend:** React 18, TypeScript, Tailwind CSS, Vite, React Router, Lucide Icons, Recharts. Mobile-first smartphone layout with bottom navigation bar (`Home`, `Months`, `Collect`, `Members`, `Payouts`) plus responsive desktop sidebar.
- **Backend:** Node.js, Express, TypeScript, Zod validation, `helmet`, `express-rate-limit`, `bcryptjs` (cost 12), HTTP-only JWT cookies, `pdfkit`, `exceljs`.
- **Database:** MySQL 9.7 with Prisma ORM (`backend/prisma/schema.prisma`, 13 normalized tables).

## 2. Financial Engine (`backend/src/engine/calculations.ts`)
- All monetary values are stored and calculated in **integer paise (`BigInt`)** (`1 INR = 100 paise`).
- `Expected Collection = (N × B) + (R × E)` where `N` = active members, `R` = confirmed prior recipients.
- `Expected Payout = Expected Collection − C`.
- Only **confirmed** payouts increase a member's future installment (`B → B + E`) and increment `R`.
- Overpayments are stored separately in `members.advance_balance_paise` and require explicit collector allocation.
- Payments are never silently overwritten; corrections use non-destructive reversals (`REVERSED` + `PAYMENT_REVERSAL` ledger entry).

## 3. Running Locally
1. **Backend (`http://localhost:4000`):**
   ```powershell
   cd c:\sahajledger\backend
   npm.cmd run dev
   ```
2. **Frontend (`http://localhost:5173`):**
   ```powershell
   cd c:\sahajledger\frontend
   npm.cmd run dev
   ```
3. **Default Seeded Collector:** `collector@sahajledger.in` / `Collector@123` (change password in **Settings**).

## 4. Production Deployment Checklist
- Set `NODE_ENV=production` and a strong 32+ character `JWT_SECRET` in `backend/.env`.
- Serve behind HTTPS reverse proxy (Nginx/Caddy/Cloudflare) so HTTP-only cookies use `Secure`.
- Schedule regular MySQL `mysqldump` backups and/or use **Settings → Create & Download Backup**.
