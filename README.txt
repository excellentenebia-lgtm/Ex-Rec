Ex-Rec website — LOCAL-ONLY EDITION
Open index.html (or use the GitHub Pages link).
index.html = sign up and sign in, app.html = store workspace, admin.html = admin, agent.html = sub-admin.

Ex-Rec no longer connects to Supabase or any cloud database. Account details and business records are stored in the browser/device using local storage. Offline use is supported after the site has loaded and been saved/bookmarked.

IMPORTANT LIMITATIONS
- Data entered on one phone or computer does not automatically appear on another device.
- Clearing browser data, changing browsers, or losing the device can remove locally stored records. Download backups regularly and keep them somewhere safe.
- Admin approvals, registrations, receipts, and sub-admin records are local to the browser/device. There is no central shared account database.
- A local-only website cannot provide secure server-side administrator authentication or shared access control.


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
(key exrec_ref_events_v1). On a real shared database, send those events to the server so the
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
