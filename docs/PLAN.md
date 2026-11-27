# Blueprint Gym — Plan (draft)

Owners-only gym management app for **Blueprint Gym**. **Phone-first PWA** (installable from the browser, "Add to Home Screen").
Status: **Phase 1 built** (plus owner/manager roles, My account and the 2026-11-26 audit fixes). Not deployed (dev setup only).

---

## 1. Principles

- **Phone first**: every screen designed for a ~375px screen, one-hand use, big tap targets (min 44px), bottom tab bar.
- **Fast check-in**: a check-in should take under 5 seconds (search → tap, or scan QR).
- **Works on bad internet**: check-ins and payments queue offline and sync when back online.
- **Every change is traceable**: each payment/check-in records which owner entered it.
- **Money in MWK**, stored as integers (no decimals) to avoid rounding errors.

## 2. Stack

| Layer | Choice |
|---|---|
| Frontend | React + Vite + TypeScript, `vite-plugin-pwa` (service worker, offline cache) |
| Offline queue | IndexedDB (via `idb`) — pending check-ins/payments synced on reconnect |
| QR scanning | Phone camera via `html5-qrcode` (or `BarcodeDetector` where supported) |
| Backend | Node + Express + TypeScript |
| Database | PostgreSQL (Docker for dev) |
| Auth | Phone/email + password, bcrypt, JWT in httpOnly cookie; rate-limited login |
| Charts | Recharts |
| Exports | Excel (`exceljs`), PDF receipts (`pdfkit`) |
| Later | SMS/WhatsApp reminders; PayChangu for mobile money |

## 3. Database schema (as built)

```
owners                         -- the gym has exactly two users: one owner, one manager
  id, full_name, phone (unique, digits only), email (unique, lowercase, optional), password_hash
  role                text  -- 'owner' | 'manager' (CHECK)
  is_active           bool
  token_version       int   -- bumped on password change / "log out all devices"; invalidates old JWTs
  failed_login_count  int, locked_until timestamptz  -- 5 failures -> locked 15 min
  created_at
  (trigger: the last active owner can never be disabled or demoted)

plans          id, name, duration_days, price_mwk, visit_limit null, is_active, created_at

members
  id, member_code (GM-0001), full_name, phone, gender ('male'|'female'|null), photo_url null,
  status ('active'|'frozen'|'archived'; archived is never deleted), joined_on, created_by, created_at
  (no date of birth, notes or emergency contact)

subscriptions
  id, member_id, plan_id, start_date, end_date (inclusive), price_mwk, discount_mwk, amount_due_mwk,
  status, created_by, created_at, client_id (unique; idempotent sales)
  CHECK end_date >= start_date, price/discount >= 0, amount_due = price - discount

payments
  id, member_id, subscription_id null, amount_mwk (1..100,000,000), method, reference, paid_at,
  receipt_no (unique, R-YYYY-000123), recorded_by, voided_at, void_reason, client_id (unique), created_at

check_ins
  id, member_id, subscription_id (the CURRENT plan), checked_in_at, checked_out_at null,
  method, allowed, recorded_by, client_id (unique), created_at

audit_log      id, owner_id, action, entity, entity_id, details jsonb, created_at
```

**Derived values (computed in SQL, not stored):**
- Member balance = sum(amount_due of subscriptions) - sum(non-voided payments).
- Member state: `active` / `expiring` (<= 5 days left and not already renewed) from the CURRENT plan (start <= today <= end); `upcoming` (only a future plan); `expired`; `none`. Frozen and archived are member statuses shown on top.

**Key indexes:** `check_ins(checked_in_at)`, `check_ins(member_id, checked_in_at)`, partial `check_ins(member_id) WHERE checked_out_at IS NULL`, `payments(paid_at)`, partial `payments(member_id) WHERE voided_at IS NULL`, `subscriptions(member_id, end_date)`, `members(full_name)` (trigram), `members(phone)`. Per-day filters are timestamptz ranges in the gym time zone so these indexes are used.

**Rule:** one check-in per member per day by default (warn on duplicate, allow override).

## 4. Screens (phone)

Bottom tab bar: **Home · Check-in · Members · Payments · More**

| # | Screen | What it shows / does |
|---|---|---|
| 1 | **Login** | Phone/email + password. Stays logged in on the owner's phone. |
| 2 | **Home (dashboard)** | Today: check-ins, money received. This month: income, new members. Cards: "Expiring this week (N)", "Owing money (N)". Check-ins by hour chart. |
| 3 | **Check-in** | Big search box (name/phone/code) + **Scan QR**. Result card: green (active), orange (expiring), red (expired/owes) with one big **Check in** button. Red → "Renew now" shortcut. |
| 4 | **Members list** | Search, filter chips: Active / Expiring / Expired / Owing. Row: photo, name, end date, status dot. "+ Add member" button. |
| 5 | **Add / edit member** | Name, phone, photo (camera), optional fields. Save → choose plan → record first payment (one flow). |
| 6 | **Member profile** | Status, current plan + days left, balance. Tabs: Payments · Attendance (calendar) · Info. Actions: Renew, Record payment, Freeze, QR card, Call/WhatsApp. |
| 7 | **Renew / sell plan** | Plan → start date (defaults to day after current end) → discount → method → save → receipt. |
| 8 | **Record payment** | Amount, method, mobile-money reference, which subscription. |
| 9 | **Receipt** | Receipt no., member, amount, method, recorded by. Share as PDF/WhatsApp. |
| 10 | **Payments list** | Date range, method filter, totals on top. Void with reason. |
| 11 | **Attendance** | Today's check-ins (live); history by date; per-member counts. |
| 12 | **Reports** | Income by day/week/month and method; attendance trends; peak hours; plan popularity; Excel/PDF export. |
| 13 | **Plans & prices** | Create/edit plans (old subscriptions keep old price). |
| 14 | **Management portal** (owner only) + **My account** (both) | Add the manager, reset their password, disable/enable. My account: name, phone, email, password, log out all devices. |
| 15 | **Settings** | Gym name, logo, receipt footer, expiring-soon days, export all data. |
| 16 | **Activity log** | Who did what and when. |

Top bar shows an offline indicator: "Offline — 3 items will sync".

## 5. Build phases

**Phase 1 — MVP:** login, members, plans, subscriptions + payments + receipts, check-in by search, Home dashboard, payments list, PWA install.

**Phase 2:** QR member cards + camera scan, offline queue + sync, reports + exports, activity log, freeze membership.

**Phase 3:** expiry reminders (SMS/WhatsApp), PayChangu mobile money, expenses + profit, staff role.

## 6. Confirmed by owners

- Gym name: **Blueprint Gym**
- Plans (seed data, editable in Plans & prices):

| Plan | Duration | Price |
|---|---|---|
| Daily | 1 day | MWK 2,000 |
| 2 Weeks | 14 days | MWK 15,000 |
| Monthly | 30 days | MWK 40,000 |

## 7. Still open (defaults used until answered)

1. Discounts (student/couple)? — default: free-form discount field on each sale
2. Part payments allowed? — default: yes, balance tracked
3. Expired member let in "on credit"? — default: allowed with a warning, logged
4. How many owners log in? — decided: exactly two users, an Owner and a Manager
5. Member photos? — default: optional
6. Branches? — default: one branch
