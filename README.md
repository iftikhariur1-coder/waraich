# Waraich Express — Bus Booking Starter

A Cloudflare Pages + Functions + D1 starter for Waraich Express.

## Included
- Passenger website with route search, journey fare calculation, 45-seat seat picker, booking submission and booking lookup.
- Admin dashboard with booking review, fare editing, stop/segment management, seat blocking/unblocking, trip/booking overview.
- Cloudflare Pages Functions API and D1 schema.
- Supplied logo, 45-seat layout reference, and signature image copied into `public/assets/` unchanged.
- Print-friendly ticket/receipt with owner's supplied signature image.

## Important setup
1. Create a new GitHub repository and upload the contents of this folder (not the ZIP itself).
2. Create a Cloudflare Pages project connected to that repository.
3. Create a Cloudflare D1 database, e.g. `waraich-express-db`.
4. In Cloudflare Pages > Settings > Functions > D1 database bindings, bind:
   - Variable name: `DB`
   - Database: your new database
5. Apply `schema.sql` in the D1 console.
6. Set a production environment variable:
   - `ADMIN_PASSWORD` = a strong password of your choice
   - `SESSION_SECRET` = a long random secret
7. Deploy. Open `/admin.html` and sign in using the password you configured.

If the D1 binding or secrets are missing, the website shell can load but data operations will return a setup error.

## Initial journey segments and fares
- Karachi → Hyderabad: Rs 500
- Hyderabad → Sukkur: Rs 1,000
- Sukkur → Rahim Yar Khan: Rs 700
- Rahim Yar Khan → Multan: Rs 600
- Multan → Lahore: Rs 900
- Lahore → Rawalpindi: Rs 1,200
- Rawalpindi → Swabi: Rs 1,000
- Swabi → Topi: Rs 600
- Full journey total: Rs 6,500

Fares are stored as editable adjacent-stop segment fares. A journey fare is calculated by summing the segments between the selected boarding and destination stops.

## Seat layout
45 seats, Executive Class, 2+2 seating. Seats 1–40 are arranged as ten rows of four; seats 41–45 form the last row. Seat map is generated from the supplied reference layout.

## Current limitations / production checklist
- This starter intentionally does not integrate payment gateways, SMS/WhatsApp APIs, live GPS, or identity verification.
- Admin authentication is password-based with a signed HttpOnly session cookie. Configure strong secrets and use HTTPS.
- Before accepting real bookings, test concurrent seat selection, booking approvals, cancellations and receipt details.
- No trip date/vehicle assignment workflow is configured yet; bookings are recorded against a selected travel date and route.


## Admin booking notifications (added)

The notification feature keeps the existing shared Admin login and booking workflow.
It provides:
- Web Push notifications on each admin device after a new booking is saved.
- A notification click that opens `/admin.html`.
- Dashboard polling every 20 seconds while the admin dashboard is open.
- A dashboard sound and an in-page alert when a newly submitted booking appears.

### One-time D1 migration

Run the contents of `migrations/001_push_subscriptions.sql` in the existing production D1 database.
This creates only the `push_subscriptions` table and does not alter existing bookings, fares, stops, or seat blocks.

### Configure VAPID keys

Run this locally in the project folder (Node.js required):

```bash
node scripts/generate-vapid-keys.mjs
```

Add the three printed values in Cloudflare Pages > Settings > Variables and Secrets:
- `VAPID_PUBLIC_KEY` (plain text variable)
- `VAPID_PRIVATE_KEY` (secret; never share or commit it)
- `VAPID_SUBJECT` (a real contact email, e.g. `mailto:you@example.com`)

Keep the same VAPID key pair for all deployments. Do not regenerate it after admin devices have subscribed, or those subscriptions will need to be enabled again.

After deployment, each admin device must open `/admin.html`, log in, and press **اطلاعات فعال کریں** once. Each device/browser creates its own subscription; new booking alerts are sent to every subscribed device. Browser notification permission and push support are required. Push delivery depends on the browser's push service and device settings.

The dashboard's in-page polling and sound work while the admin dashboard is open. Web Push is the background notification path when the dashboard is closed.
