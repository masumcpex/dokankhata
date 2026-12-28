<div align="center">

# CPEX Shop

**Multi-shop business and canteen management, built for Bangla-speaking shopkeepers.**
Point of sale, stock, credit book and a read-only customer portal. Installable on any phone.

[Live demo](https://masumcpex.github.io/dokankhata/) · [Setup](#quick-start) · [Upgrading](#upgrading-an-existing-database) · [Security](#security-model) · [বাংলা গাইড](#বাংলা-সংক্ষিপ্ত-গাইড)

![PWA](https://img.shields.io/badge/PWA-installable-d6b27a?style=flat-square&labelColor=151516)
![Stack](https://img.shields.io/badge/stack-vanilla%20JS%20%2B%20Supabase-d6b27a?style=flat-square&labelColor=151516)
![Build](https://img.shields.io/badge/build%20step-none-d6b27a?style=flat-square&labelColor=151516)
![Hosting](https://img.shields.io/badge/hosting-free-d6b27a?style=flat-square&labelColor=151516)

<img src="docs/preview.png" alt="CPEX Shop dashboard in dark and light mode, and the customer portal" width="100%">

<sub>Dashboard (dark and light) and the customer portal. Screenshots use demo data.</sub>

</div>

---

## Overview

CPEX Shop replaces the paper ledger of a small shop or site canteen. It was designed for canteens on construction sites in Malaysia, where most sales are on credit and every customer has a numbered "book". It runs entirely in the browser, stores data in Supabase, and costs nothing to host on a small scale.

| | |
|---|---|
| **Currency** | RM (configurable per deployment) |
| **Languages** | Bangla and English, switchable at any time |
| **Themes** | Dark (default) and light, remembered per device |
| **Platforms** | Android, iPhone and desktop, installable as a PWA |

## Features

**Sales and POS**
- Barcode scanning with the phone camera. The scanner stays open, so a whole basket scans in one go, with a beep and haptic feedback on every read.
- Cash, online banking or QR, and credit sales, including split payments.
- Fresh-market items that skip stock counting. Unknown barcodes can be registered on the spot.
- Printable bills, which can also be saved as PDF from the print dialog.

**Products and stock**
- Categories, photos, barcodes, custom units, minimum stock levels and low-stock alerts.
- Stock in, stock out and recount, each with a reason and an audit trail.
- CSV import and export.

**Credit book (Baki Khata)**
- One numbered book per customer, assigned automatically from the smallest free number.
- Quick daily entry with a calculator keypad, payments received, opening balances, undo and voiding.
- Customer profile with a full ledger, bill details, running balance, statement print and CSV export.

**Customer portal**
- A customer sees only their own account: balance, dated bills with items, payments, and their own purchase trend (today against yesterday, this month against the same days last month).
- Sign in with Google using a one-tap invite link that is valid for 24 hours and works once. Afterwards the customer signs in with Google alone.
- Strictly read-only, enforced by the database. The shopkeeper can revoke access at any time.

**Dashboard and reports**
- Sales, collections, outstanding credit, expenses, profit and low-stock alerts, with real day-over-day comparison.
- Sales by day, week and month, by category and by payment method, plus top sellers and recent activity.

**Multi-shop and team**
- Many independent shops on one deployment, each fully isolated.
- Roles: owner, manager, staff and viewer. Cost prices and profit are hidden from roles that should not see them.
- Super-admin console for issuing one-time shop invitation codes.

## Accounting rules

The numbers are consistent everywhere because they come from one set of rules.

- **Today's sales** = cash sales + new credit sales.
- Money collected against old credit is **never** counted as sales. It reduces what a customer owes.
- An **opening balance** only increases what a customer owes. It is not a sale, a bill or a purchase.
- **Current due** = opening balance + credit purchases − payments received − valid adjustments.
- Bills and ledger entries are **never deleted**, only voided with a reason. Deleting a customer deactivates them and clears their due from the totals.

## Tech stack

| Layer | Choice |
|---|---|
| Front end | HTML, CSS and vanilla JavaScript (ES modules), hash router, service worker. No bundler and no build step. |
| Back end | Supabase: PostgreSQL, Row Level Security, SQL functions (RPC), Auth and Storage |
| Hosting | GitHub Pages, or any static host |
| Auth | Email and password, Google OAuth |

## Quick start

> Everything below uses free tiers. You need a Supabase account and a GitHub account.

### 1. Create the database

1. Create a project at [supabase.com](https://supabase.com) (region: Singapore is closest to Malaysia).
2. In **SQL Editor**, run `supabase/schema.sql` in full.
3. Run `supabase/storage.sql` (image storage).

### 2. Connect the site

In **Project Settings → API** copy the **Project URL** and the **anon public** key into `js/config.js`:

```js
SUPABASE_URL: "https://xxxx.supabase.co",
SUPABASE_ANON_KEY: "eyJhbGciOi...",
```

> Use the **anon** key only. Never publish the `service_role` key.

### 3. Configure sign-in

In **Authentication**:

- **Providers → Email:** enabled, with *Confirm email* on.
- **URL Configuration:** set *Site URL* to your site address and add `https://<your-site>/**` to *Redirect URLs*.
- **Providers → Google (optional but recommended):** create an OAuth client in Google Cloud Console (type *Web application*), add `https://<project-ref>.supabase.co/auth/v1/callback` as an authorised redirect URI, then paste the Client ID and Secret into Supabase. Add yourself as a test user while the consent screen is in testing.

### 4. Publish

Upload the project to a GitHub repository, then **Settings → Pages → Branch: main / root**. The site goes live in a minute or two. On a phone, use **Add to Home screen** to install it.

### 5. Become the platform admin

Sign up once on the site, then run in the SQL Editor:

```sql
insert into platform_admins(user_id) select id from auth.users where email = 'you@example.com';
```

A **Super Admin** entry appears in the menu. From there you create one-time invitation codes. A new shop owner enters a code once, and their email is approved permanently.

## Upgrading an existing database

If your database was created before these features existed, run the files in this order, each one in full in the SQL Editor:

1. `supabase/update.sql` (recreates all functions and policies; safe to run more than once)
2. `supabase/patch-v5.sql`: cash and online entries, daily quick entry
3. `supabase/patch-v6.sql`: opening balances, audit report, backups of affected tables
4. `supabase/patch-v7.sql`: product barcodes
5. `supabase/patch-v8.sql`: fresh-market items, split payments, top sellers
6. `supabase/patch-v9.sql`: customer Google portal and access codes
7. `supabase/patch-v10.sql`: give a customer access by Gmail
8. `supabase/patch-v11.sql`: master product catalog
9. `supabase/patch-v12.sql`: delete catalog products for good
10. `supabase/patch-v13.sql`: catalog tabs (new / all / mine), hide products, staff discount lock

To check that it worked:

```sql
select proname from pg_proc where proname in ('adjust_stock','cust_redeem','add_opening_balance','create_sale');
```

Four rows should come back. Upload the matching front-end files afterwards and hard-refresh the app.

## Security model

- Every table carries a `shop_id`, and **Row Level Security** makes the database itself enforce shop isolation. The front end is not trusted.
- Stock, balances and invoice numbers can only change through `SECURITY DEFINER` functions that validate the caller's role.
- Customer access is granted only through single-use, 24-hour codes. Redeeming is atomic. A Gmail account can link to a book once, a book to one Gmail, and five wrong attempts in 15 minutes lock the user out.
- The customer portal reads through functions that return only that customer's data. Customers have no direct table access.
- Shop invitation codes are stored hashed.
- Uploaded photos are compressed in the browser before they reach storage.

## Backups

- Supabase Free has no automatic backups. Download a CSV export at least once a month from **Settings**, or move to Pro for daily backups.
- Free projects pause after a week of inactivity. Restore them from the Supabase dashboard.

## Project structure

```
index.html            application shell
portal.html           standalone read-only customer page (personal link)
css/app.css           design system, dark and light themes
js/app.js             boot, routing, sign-in, customer home
js/state.js           state, theme, brand colour
js/ui.js              shared components, barcode scanner
js/pages/*.js         one module per screen
js/portal.js          customer portal
supabase/             schema, storage policies and upgrade patches
tests/                database and browser test suites
```

## Roadmap

- Full restore from CSV (export is complete; only product import exists today).
- Hiding cost prices at the database level for staff roles (currently hidden in the interface).
- Offline selling.
- Google Play release, wrapping this same PWA.
- Server-generated PDF statements (printing from the browser works today).

## Contact

Questions and feedback: [masumcpex.com](https://masumcpex.com/#contact)

---

## বাংলা সংক্ষিপ্ত গাইড

**CPEX Shop** মালয়েশিয়ার কনস্ট্রাকশন সাইটের বাংলা ক্যান্টিন ও দোকানের জন্য বানানো। বিক্রি, স্টক, বাকি খাতা ও কাস্টমারের নিজের হিসাব দেখার পেজ, সবই এক অ্যাপে। ওয়েবসাইট GitHub Pages-এ আর ডাটাবেস ও লগইন Supabase Free-তে, তাই খরচ নেই।

**চালু করার ধাপ:**
1. Supabase-এ প্রজেক্ট খুলে SQL Editor-এ `supabase/schema.sql` ও `supabase/storage.sql` Run করুন।
2. `js/config.js`-এ Project URL ও **anon** key বসান (service_role key কখনও নয়)।
3. Authentication-এ Site URL ও Redirect URL দিন, আর Google লগইন চালু করুন।
4. GitHub-এ সব ফাইল আপলোড করে Settings → Pages চালু করুন।
5. নিজে সাইন আপ করে নিজেকে সুপার অ্যাডমিন করুন (উপরের ধাপ ৫), তারপর গোপন কোড বানিয়ে দোকানদারদের দিন।

**কাস্টমারের হিসাব:** কাস্টমার প্রোফাইলের ⋮ মেনু থেকে "Google কোড" চাপলে WhatsApp-এ একটা লিংক যায়। কাস্টমার লিংকে চেপে Google দিয়ে ঢুকলেই নিজের হিসাব দেখে, কিছু বদলাতে পারে না। লিংক ২৪ ঘণ্টা ও একবারের।

**পুরোনো ডাটাবেস আপডেট:** উপরের "Upgrading" অংশের ক্রম মেনে `update.sql`, তারপর `patch-v5` থেকে `patch-v11` পর্যন্ত একটার পর একটা Run করুন।

**ব্যাকআপ:** Free প্ল্যানে অটো ব্যাকআপ নেই, তাই মাসে অন্তত একবার সেটিংস থেকে CSV নামিয়ে রাখুন।
