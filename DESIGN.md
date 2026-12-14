# SahajLedger Design System (`DESIGN.md`)

## 1. Product & Audience Context
- **Product:** SahajLedger — A mobile-first group savings, collection, and member ledger application (React + Tailwind CSS + Lucide icons + Recharts).
- **Primary User:** Community/group **collectors** managing 20+ members across monthly cycles on their **mobile phones** in the field.
- **Mobile-First Ergonomics:** Sticky bottom navigation bar for core daily tabs (`Home`, `Members`, `Collect`, `Reports`, `More`), 48px+ thumb-zone tap targets, single-column scannable cards, and bottom sheets for quick payment entry.
- **Design Goal:** Combine **modern fintech clarity and warmth** with **effortless local-user usability**—zero jargon, unmistakable hierarchy, and 1-tap primary actions.

---

## 2. Visual Identity & Color Tokens
- **Primary Brand (Deep Navy):** `#0f2942` (headers, primary navigation, high-trust anchors), `#142d4c` (hover/active navy), `#1e3a5f` (subtle borders/secondary navy)
- **Primary Action / Accent (Teal):** `#0d9488` (primary CTAs like "Record Collection", active states, positive progress)
- **Surfaces (Daylight High-Contrast):**
  - App Background: `#f8fafc` (soft slate-white, reduces glare outdoors)
  - Card Surface: `#ffffff` with `1px solid #e2e8f0` border and subtle elevation
- **Semantic Status Colors (Color + Text Label, never color alone):**
  - Collected / Paid: Emerald `#059669` on `#ecfdf5`
  - Pending / Due Soon: Amber `#d97706` on `#fffbeb`
  - Overdue / Missed: Rose `#e11d48` on `#fff1f2`
- **Text Hierarchy:**
  - Primary Text: `#0f172a` (high contrast for outdoor readability)
  - Secondary / Muted Text: `#475569`

---

## 3. Typography & Numbers
- **Font Family:** `Plus Jakarta Sans` (headings/UI) + `Inter` (body)
- **Tabular Numerals:** Always use `tabular-nums` (`font-variant-numeric: tabular-nums`) on all currency amounts (`₹`), member counts, and dates so ledger columns align cleanly.
- **Minimum Body Size:** `15px–16px` for primary labels and ledger rows so field collectors can scan without squinting.

---

## 4. Creative & Local-User-Friendly UX Rules
1. **Icons Always Paired with Plain Labels:** Never use icon-only buttons in navigation or primary actions. Pair every Lucide icon with a short, human label (e.g., `Collect`, `Members`, `Passbook`).
2. **Thumb-Friendly Tap Targets:** All buttons, filter chips, and list rows must have at least `44px–48px` height.
3. **1-Tap Primary Action:** The collector's most frequent task ("Record Payment / Collection") must be reachable in 1 tap from both the Dashboard and any Member row.
4. **Human Language Over Jargon:** Use clear everyday terms (`Due this month`, `Saved safely`, `Archived members`) instead of accounting or technical jargon.
5. **Visual Warmth & Clarity:** Use generous card padding (`16px–24px`), rounded corners (`12px` cards, `8px` buttons/inputs), and clean summary hero cards with a subtle progress bar showing monthly collection progress.
6. **Complete States:** Every list/screen must include a friendly empty state, clear search/filter feedback, and non-intrusive confirmation toasts.
