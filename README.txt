Ex-Rec website
Open index.html (or upload the whole folder to a web host).
index.html = sign up and sign in, app.html = the store, admin.html = admin.
Admin: admin.html   Email: enebiae@gmail.com   Password: create this account in Supabase Authentication.

IMPORTANT V28: Supabase Cloud is integrated. Registration, sign-in, email verification, receipt submission and administrator approval require an internet connection. After an account is approved and its active profile has synced to the device, normal business work can continue offline; local changes synchronise when the device reconnects. Users may also keep working online at all times. Keep Row Level Security enabled.

NEW IN v20 (sub-admin dashboard, agent.html)
- Bank details: each sub-admin saves their account once (bank, 10-digit number, account name).
  Admin sees it in the Sub-admins tab with a Copy button, and the "Have you sent..." prompt names
  the account. Payout requests and paid payouts keep a copy of the account used. Admin gets a
  warning if the account was changed after a payout was requested, or in the last 3 days.
- Pitch tools: "How to sell Ex-Rec" guide, a flyer (A4, printable) or WhatsApp-status image with the
  agent's QR code and referral code, and a demo link (demo.html?ref=CODE). The demo is a sample shop
  that stores nothing and never touches real store data.
- Referral funnel: link opens -> sign-ups -> started (trial or receipt) -> paid, with the biggest drop
  highlighted and a one-tap WhatsApp "Nudge" for stores that need follow-up.

NOTE: like the rest of the site, link opens and demo views are saved in the browser they happen in
(key exrec_ref_events_v1). On a real online database, send those events to the server so the
agent's funnel counts visits from shopkeepers' own phones. Account numbers are also stored in
the browser until then.

COMMISSION TIERS (v20)
Base rate stays 50% of each referred store's first two payments. It rises once a
sub-admin has this many stores that have paid at least once: 10 stores = 52% (Bronze), 20 stores = 55% (Silver).
The new rate applies to all of that sub-admin's earnings, so what admin owes is recalculated automatically.
To change the numbers, edit the TIERS list at the top of js/agent.js and in js/more.js (keep both the same).

APPROVAL NOTIFICATIONS AND ONE-TAP RENEWAL (v20, js/alerts.js)
- When admin approves a store's payment receipt, the store gets a device notification, the Ex-Rec ring,
  and a celebration card ("Your account is approved" or "Renewal approved", with the new end date).
  It fires once per receipt, including if the app was closed when it was approved.
- When admin approves a sub-admin application, the applicant gets the same kind of notification with their code.
- The expiry banner (7 days or less left) now has a "Renew ₦X" button. It opens a sheet with the store's
  current plan already chosen (Weekly, Monthly or Yearly can be switched), the Opay account with a copy button,
  and a receipt upload. After sending, the banner says the receipt is under review. Extra stores get the half price.
- After sending a receipt, a "Notify me when approved" button asks for notification permission.
NOTE: notifications reach the device while the Ex-Rec page is open or in the background. A closed phone only
learns about an approval when Ex-Rec is next opened, until the site has a server that can send real push messages.

SUB-ADMIN APPROVAL PAGE AND FRAUD CHECKS (v20, admin > Sub-admins)
- New card layout with Pending / Approved / Rejected tabs and a "Total you owe" figure.
- Same flow as store receipts: the list only shows "View receipt". Approve and Reject exist only inside the
  receipt view, so a receipt has to be opened before an application can be approved or rejected.
- Fraud checks (shown as a red box on the sub-admin card and repeated in the "Have you sent..." prompt before paying):
  all referrals share one phone number; a referral uses the sub-admin's own phone number (new);
  none of the referred stores older than 3 days has recorded anything in the app; plus the existing
  duplicate receipt image warning.
- Commission is paid on each store's first two approved payments only (COMMISSION_PAYMENTS in js/more.js and js/agent.js).

SUB-ADMIN MENU, DEBTS BUTTON, TIERS (v20)
- agent.html is now split into pages opened from a left menu (Overview, Bank details, Share link & QR, Pitch tools,
  Referral funnel, My stores, Alerts, Payouts, Leaderboard). The last page opened is remembered.
- Customer Debts: the WhatsApp reminder button was invisible because its green colour classes were never built into
  styles.css. It now uses its own .debt-wa style (and the card layout is tidier on phones).
- Tiers: Starter 50%, Bronze 52% at 10 paying stores, Silver 55% at 20 paying stores.

v21 CHANGE (admin > Sub-admins)
- The list now shows only each sub-admin's name, location and phone number, with a "More" button.
  More opens everything else: status, date, code, tier, stats, fraud check, bank details, payout and receipt buttons.
- The application form now asks for the sub-admin's location. Sub-admins who applied before v21 show "Location not added".

v22 CHANGES
- Admin home: new "Pending Sub-admins" card with the number of applications waiting. Tap it to open Sub-admins on the Pending tab.
- Store dashboard: "Today's Total Sales" and "Customers Served Today" are now tappable. Both open the Daily Sales Record on today's date.

v23 CHANGES
- Removed the "Ex-Rec website" button from the sub-admin dashboard menu.
- Admin home: new "Pending Sub-admin Payouts" card (number of payout requests and the total requested). Tap it to open Sub-admins on the Approved tab, where sub-admins with a payout request are listed first.


V27 SETUP
1. Open Supabase Dashboard > SQL Editor and run SUPABASE_SETUP.sql.
2. Open Authentication > Users > Add user. Create enebiae@gmail.com with a strong password.
3. If you want users to sign in immediately after registration, configure email confirmation according to your launch policy; otherwise users must verify email first.
4. Upload the complete V27 folder to your GitHub Pages repository.
5. Test registration on one phone and administrator sign-in on another.
6. Never publish a service_role/secret key. Only the publishable key is in js/supabase-config.js.

NOTE: Existing V26 browser-local accounts are not automatically migrated. Export/backup any important V26 data before switching. The initial cloud bridge synchronises business account payloads and payment receipts; other global legacy modules may still keep their own browser-local data until separately migrated.


V27 REGISTRATION QUEUE FIX
--------------------------
If you already ran SUPABASE_SETUP.sql before this update, run SUPABASE_REGISTRATION_FIX.sql once in Supabase SQL Editor. It adds the pending-registration queue without deleting existing data. Registration submissions are visible to the administrator even when email confirmation is enabled.


V28 UPDATE
- Run SUPABASE_V28_PERMISSIONS.sql once in Supabase SQL Editor if the app reports permission denied for either Ex-Rec table. It grants table privileges but does not disable RLS.
- Receipt images are resized before local/cloud storage; PDFs are limited to 1.2 MB. Receipt submission displays progress and only reports successful submission after Supabase confirms the write.
- Cloud writes are debounced to avoid sending the entire business profile on every rapid local save. Offline changes are uploaded before cloud data is refreshed, preventing a reconnect refresh from overwriting queued local work.
- The service-worker cache version is updated so deployed devices request the V28 scripts.
