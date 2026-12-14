# SahajLedger Development Progress

## Phase 1: Foundation (Completed)
- [x] MySQL 9.7 (`sahajledger`), Node.js LTS (`v26.15.0`), Express + TypeScript + Prisma ORM (13 tables)
- [x] Collector authentication (bcrypt cost 12, HTTP-only JWT cookies, rate limiting, password change)
- [x] Demo seed (1 collector, 1 initial group, 20 demo members, 20 months)

## Phase 2: Dashboard and Members (Completed)
- [x] Stitch UI designs & `SahajLedger` Design System (`DESIGN.md`)
- [x] Dashboard summary API (11 financial cards) & Members CRUD/Search/Filter/Archive/Profile

## Phase 3: Financial Engine (Completed)
- [x] Pure integer-paise financial calculation engine (`calculations.ts`, 10/10 Vitest tests)
- [x] Mobile-first bottom navigation bar (`Home`, `Months`, `Collect`, `Members`, `Payouts`)

## Phase 4: Monthly Collections (Completed)
- [x] Mobile-first Collection Register & automatic installment generation

## Phase 5: Payments (Completed)
- [x] Atomic partial/full/overpayment recording, Cash/UPI/Bank/Other, idempotency protection
- [x] Separate unallocated advance balance & explicit advance allocation
- [x] Non-destructive payment reversals & `A5` PDF receipts

## Phase 6: Payouts (Completed)
- [x] Payout recipient assignment, duplicate prevention, atomic confirmation, `₹5,000 → ₹6,000` future installment updates, & PDF payout receipts

## Phase 7: Reminders (Completed)
- [x] Pending member selection, customizable templates, strict approval workflow, & manual click-to-WhatsApp sharing

## Phase 8: Reports & Activity History (Completed)
- [x] Daily, Monthly, Member, & Overall Group reports in PDF, Excel (`.xlsx`), and CSV
- [x] Permanent Activity History audit trail

## Phase 9: Finalization (Completed)
- [x] SHA-256 verified database backup creation & integrity verification (`/api/backup/*`)
- [x] Financial reconciliation audit check (`/api/backup/reconcile`)
- [x] Security review, full regression verification, & [ARCHITECTURE.md](file:///c:/sahajledger/docs/ARCHITECTURE.md)
