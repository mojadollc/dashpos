# Payroo POS — Full Feature Documentation

> Built by MOJADOO · Next.js 14 · PostgreSQL (Prisma) · Cloudflare R2 · PWA

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Authentication & User Roles](#2-authentication--user-roles)
3. [Point of Sale (POS)](#3-point-of-sale-pos)
4. [Inventory Management](#4-inventory-management)
5. [Reports & Analytics](#5-reports--analytics)
6. [E-Wallet Services](#6-e-wallet-services)
7. [Utang (Credit Tracking)](#7-utang-credit-tracking)
8. [Loyalty Program](#8-loyalty-program)
9. [Delivery Module](#9-delivery-module)
10. [Bill Payments](#10-bill-payments)
11. [Cash Register](#11-cash-register)
12. [Store Expenses](#12-store-expenses)
13. [Checklist & Elista](#13-checklist--elista)
14. [Market Intelligence](#14-market-intelligence)
15. [Backup & Data Export](#15-backup--data-export)
16. [Settings](#16-settings)
17. [User Management](#17-user-management)
18. [Branch Management](#18-branch-management)
19. [Subscription & Plans](#19-subscription--plans)
20. [Admin Management Panel](#20-admin-management-panel)
21. [PWA & Offline Support](#21-pwa--offline-support)
22. [Technical Architecture](#22-technical-architecture)

---

## 1. System Overview

Payroo POS is a **multi-tenant, mobile-first Point of Sale system** designed for Philippine sari-sari stores, retail shops, food stalls, pharmacies, and other small businesses. It runs as a Progressive Web App (PWA) installable on Android and iOS, and also works on desktop browsers.

Each store owner subscribes to a plan (Basic, Gold, or Enterprise) and gets their own isolated data environment identified by a `storeId` (their Firebase `externalId`). All data is stored in a shared PostgreSQL database with row-level isolation by `storeId`.

**Key design principles:**
- Mobile-first UI with full desktop support
- Offline-capable via IndexedDB (IDB) and service worker
- Real-time product sync across devices
- Philippine Peso (₱) currency, Philippine time (UTC+8) throughout
- Feature gating by subscription tier

---

## 2. Authentication & User Roles

> For full multi-branch auth details see [`docs/MULTI_BRANCH_AUTH.md`](./MULTI_BRANCH_AUTH.md)

### How it works

There are two separate login flows:

**Store Owner Login** (`/login` → Owner tab)
- Authenticates with **email or any store ID** + 4-digit PIN
- Email must match a `CustomerSubscription` record in the database
- On success, a `UserSession` row is created in the DB and the token is stored in `localStorage`
- Redirects to `/pos` after login

**Staff / Cashier Login** (`/login` → Staff tab)
- Authenticates with username + PIN against the `StoreUser` table
- Cross-branch lookup: a cashier created under the main store can log into any branch
- If multiple branches exist, a **branch picker** is shown before entering the POS

**Forgot PIN**
- Owner enters their registered email on the login page
- A random 4-digit temporary PIN is generated
- PIN is updated on **all owner rows across all branches** (via `mainExternalId`)
- All active sessions are revoked on all devices
- Email is sent listing **all store IDs** and confirming the PIN works on all of them

### Roles

| Role | Access |
|------|--------|
| `owner` | Full access to all features, settings, reports, users |
| `subadmin` | Configurable — can be granted specific permissions |
| `cashier` | POS only by default; reports are read-only; cannot void sales |

### Session Management
- On login, a `UserSession` row is created in PostgreSQL with a 180-day TTL
- The session token (UUID) is stored in `localStorage` as `pos_session_token`
- No sensitive user data is stored client-side — only the token
- Every 60 minutes the client calls `GET /api/auth/verify?token=<token>` to validate
- On logout, `POST /api/auth/logout` deletes the session row from the DB immediately
- DB errors (503) → stay logged in, retry in 10 minutes (never false-logout)
- Startup grace period of 5 minutes prevents logout on cold boot / slow DB

---

## 3. Point of Sale (POS)

**Route:** `/pos`

The core selling interface. Supports both mobile (bottom-sheet cart) and desktop (side-by-side grid + cart) layouts.

### Product Loading Strategy
Products are loaded using a 3-tier cache:
1. **Memory cache** — instant, zero async, seeds the initial render
2. **IndexedDB (IDB)** — fast local cache, survives page refresh
3. **API** (`/api/products`) — only hits the server on cold start or after a sync

Products are shuffled on each session to give variety to the quick-select grid.

### Adding Products to Cart
- **Search bar** — type product name or barcode; results appear in a dropdown with stock badges and quantity selectors
- **Quick-select grid** — tap any product card to add 1 unit; shows sale price badge if on sale
- **Barcode scan (camera)** — tap the barcode icon to open the camera scanner
- **Hardware barcode scanner (USB OTG)** — plug in a USB barcode scanner; scans are captured via a hidden input listener and added to cart automatically

### Cart Behavior
- Cart is persisted to `localStorage` so it survives page refresh
- Each line item tracks: product, quantity, price, cost, subtotal, and selected variants
- Products with variants (e.g. size, flavor) show a variant picker bottom sheet before adding
- Stock is enforced — cannot add more than available stock
- Quantity can be edited inline with +/− steppers or by typing directly
- Estimated profit is shown in real-time (price − cost × qty)

### Checkout
- Opens a `CheckoutDialog` with payment method selection: Cash, GCash, Maya, Utang
- Cash payments show a change calculator
- On confirm:
  - A `Sale` record is created via `POST /api/sales`
  - Stock is deducted for each item
  - `InventoryTransaction` records are created for each deduction
  - `DailySalesSummary` is upserted for fast dashboard queries
  - An idempotency key prevents duplicate sales on retry

### Subscription Gate
If the subscription is expired, the entire POS page is replaced with a lock screen showing the expiry date and a "Renew Subscription" button.

---

## 4. Inventory Management

**Route:** `/inventory`

Full product catalog management with grid and list views.

### Product Fields
- Name, barcode, category, unit, cost price, selling price, stock
- Optional: description, image (uploaded to Cloudflare R2), SKU, weight, dimensions, shipping class
- Sale price toggle (marks product as on sale with a discounted price)
- Product variants (e.g. Size: S/M/L, Flavor: Original/Spicy)

### Views
- **Grid view** — product cards with image, price, stock badge
- **List view** — table with all fields and action buttons
- **Filter tabs** — All, Low Stock (≤5), Out of Stock, Categories

### Actions per Product
- **Edit** — opens `EditProductDialog` with all fields
- **Restock** — quick stock adjustment dialog (positive or negative)
- **Barcode/Price Tag** — generates a 48mm × 30mm price tag sticker with barcode image, store name, product name, and price; can print or download as PNG
- **Delete** — removes product and creates a `DeletedProduct` log entry for PWA sync

### Bulk Upload (Gold/Enterprise only)
- Upload a CSV file with columns: `name, barcode, category, unit, cost, price, stock, description`
- Preview table shows validation status per row before uploading
- Download a sample CSV template
- Valid rows are uploaded in parallel via `POST /api/products`

### Batch Print Price Tags
- Print all products or filter by category
- Opens a print window with all tags formatted for 48mm × 30mm label paper

### Stats Dashboard
- Total stock value (based on cost price)
- Total units in stock
- Product count
- Low stock + out of stock alerts

### Category Manager
- Create, rename, delete product categories
- Categories are store-scoped

---

## 5. Reports & Analytics

**Route:** `/reports`

Comprehensive sales analytics with date range filtering and CSV export.

### Today's Performance Card
Always shows the current day regardless of the selected date range:
- Gross sales, net profit, transaction count, items sold
- E-wallet commission earned today
- Tobacco sales breakdown (gross collected + net profit)
- Top 5 selling products today

### Date Range Reports
- Default: last 7 days
- Custom date range picker (calendar UI)
- All data fetched fresh from the database (no cache) on range change

### Summary Metrics
- Total gross revenue (sales + e-wallet commission + bill service fees)
- Overall net profit
- Sales of goods (gross + profit)
- E-wallet volume + commission
- Bill payments volume + service fees

### Profit Chart
- Daily bar chart showing sales profit and e-wallet commission
- Tobacco sales highlighted separately
- Built with Recharts (lazy-loaded for performance)

### Report Tabs
| Tab | Contents |
|-----|----------|
| Sales | Transaction list with void capability, payment method, status |
| Products | Product breakdown — qty sold, revenue, profit per product |
| E-Wallet | GCash/Maya transaction history with commission details |
| Tobacco | Dedicated tobacco sales report (gross income, net profit by product) |

### CSV Export (Gold/Enterprise only)
| Export | Contents |
|--------|----------|
| Sales Summary | One row per transaction with totals |
| Sales Line Items | One row per product per transaction |
| Daily Breakdown | Aggregated by day with profit margin % |
| Product Performance | Top sellers ranked by qty sold |
| E-Wallet Transactions | Full e-wallet history with commission |
| Inventory Snapshot | Current stock levels and values |

### Void Sales
- Owner/subadmin can void any completed sale from the Sales tab
- Voiding restores stock for all items
- `DailySalesSummary` is updated to subtract the voided amounts
- An `AuditLog` entry is created recording who voided and the sale value

---

## 6. E-Wallet Services

**Route:** `/ewallet`

GCash and Maya cash-in/cash-out service management with commission tracking.

### Transaction Types
- **Cash-In** — customer deposits money to their GCash/Maya wallet via the store
- **Cash-Out** — customer withdraws money from their GCash/Maya wallet via the store
- **Load** — mobile data/call load top-up (via GBits API, restricted to specific stores)

### Commission System
Each transaction type has a configurable commission rate stored in `CommissionSettings`:
- GCash cash-in rate, cash-out rate
- Maya cash-in rate, cash-out rate
- E-load fee (flat or percentage)
- Xendit/PayMongo fees for disbursements

Commission is calculated automatically when recording a transaction.

### Send Funds (PayMongo / InstaPay / PESONet)
- Send money to any Philippine bank account or e-wallet
- Supports InstaPay (instant, 24/7) and PESONet (same-day or next banking day)
- Supports QRPh — paste or upload a QR code string to send funds
- Integrates with PayMongo, Xendit, or HitPay depending on the configured `payout_provider`

### E-Load (GBits API)
- Buy mobile load for any Philippine network (Globe, Smart, TNT, TM, DITO, etc.)
- GBits wallet balance displayed in real-time
- Balance synced to DB and cached in `localStorage`

### Stats Dashboard
- Period selector: Today / This Week / This Month / All Time
- Total commission earned for the period
- Cash-in volume, cash-out volume, load volume
- Transaction count

### Commission Settings Dialog
- Adjust all commission rates per transaction type
- Changes saved to `CommissionSettings` table

---

## 7. Utang (Credit Tracking)

**Route:** `/utang`  
**Feature gate:** `utang` (subscription feature flag)

Track customer credit (utang) with payment history and credit scoring.

### Recording Utang
- Customer name (required), phone (optional)
- Amount and notes/items description
- **Network Warning** — when typing a customer name, the system checks if that customer has existing utang at any store in the network and shows a warning

### Payment Recording
- Record partial or full payments
- Payment methods: Cash, GCash, Maya
- Optional reference number for digital payments
- Balance is automatically updated; status changes to `partial` or `settled`

### QR Payment
- Generate a QR code for the customer to scan with GCash/Maya to pay their balance

### Credit Scoring
- Each customer gets a score (0–100) based on their settlement history
- Score labels: Good (≥80), Fair (≥50), Poor (<50)
- High outstanding balance reduces the score

### Stats
- Total receivable (sum of all active balances)
- Settled count
- Overdue count (balances over ₱500)
- Unique customer count

---

## 8. Loyalty Program

**Route:** `/loyalty`  
**Feature gate:** `loyalty`

Customer loyalty coin system with QR code identification.

### How it Works
- Customers are registered with name, phone, and a unique QR code
- Coins are earned on qualifying purchases based on `LoyaltyRule` configurations
- Coins can be redeemed for discounts (configurable coin-to-peso value)

### Loyalty Rules
- Set per product: buy X quantity → earn Y coins
- Managed via the loyalty rules API

### Settings
- Minimum coins required to redeem
- Coin value in pesos (e.g. 100 coins = ₱1)

### Customer Management
- Search customers by name or scan their QR code
- View coin balance, total earned, total redeemed
- Transaction history per customer

---

## 9. Delivery Module

**Route:** `/delivery` (customer-facing), `/delivery-manage` (store management)

Online ordering and delivery management for stores that enable it.

### Store Setup
- Enable/disable delivery
- Set store image, logo, description, address, phone
- Set open/close times, minimum order amount, delivery fee
- Select which products are available for delivery

### Delivery Banners
- Upload promotional banner images for the delivery storefront
- Manage banner order, title, link, and active status

### Order Management
- View incoming delivery orders
- Update order status: Pending → Confirmed → Preparing → Delivering → Delivered
- Cancel orders with reason

### Customer-Facing Store
- Browse enabled products
- Place orders with name, phone, address, and notes
- Real-time order status updates

---

## 10. Bill Payments

**Route:** `/bills`

Pay utility bills and other billers on behalf of customers.

### How it Works
- Select a biller (electricity, water, internet, etc.)
- Enter account number and amount
- A service fee is charged on top of the bill amount
- Payment is processed via Xendit
- `BillPayment` record is created with status tracking

### Revenue
- Service fee per transaction is tracked separately
- Included in the Reports "Bills" revenue card

---

## 11. Cash Register

Tracks the physical cash in the store's cash drawer.

### Operations
- **Open register** — set opening cash balance
- **Close register** — record closing balance
- **Cash in** — add cash to the drawer (e.g. from owner)
- **Cash out** — remove cash from the drawer (e.g. for expenses)

### Movements
Every sale, refund, cash-in, and cash-out creates a `CashMovement` record with:
- Type, amount, running balance after the movement
- Reference ID (links to sale if applicable)
- Created by (user ID)

---

## 12. Store Expenses

**Route:** `/restock` (includes expense tracking)

Track store-level operating expenses separate from product costs.

### Expense Categories
- Supplies, Utilities, Rent, Salaries, Marketing, Maintenance, Miscellaneous

### Fields
- Title, amount, category, date, notes, receipt image URL
- Created by (user ID for accountability)

### Reports Integration
Expenses are visible in the admin management Expenses tab for platform-level tracking.

---

## 13. Checklist & Elista

### Checklist (`/checklist`)
- Create task checklists with items that can be checked off
- Useful for daily opening/closing procedures, restocking reminders
- Checklists are per-user (linked to `userId`)

### Elista (`/elista`)
- Digital shopping/order list
- Items have: name, quantity, price, amount, notes
- Useful for creating purchase orders or shopping lists
- Linked to both `userId` and `storeId`

---

## 14. Market Intelligence

**Route:** `/market-intelligence`  
**Feature gate:** `marketIntelligence` (Enterprise only)

Anonymized market data aggregation across all stores in the network.

### How it Works
- When a sale is completed, anonymized data is written to the `MarketData` table
- Data includes: region, province, city, barangay, business type, product name, category, quantity, revenue, hour, day of week
- No personally identifiable information is stored

### Analytics
- Compare your store's performance against regional averages
- See top-selling products in your area
- Identify peak selling hours and days
- Filter by region, city, business type, product category

### Store Location Setup
- Set in Settings → Store Location
- Required fields: Region, City
- Optional: Province, Barangay, GPS coordinates (auto-detected)

---

## 15. Backup & Data Export

**Route:** `/backup`

### Database Backup
- Trigger a full database backup from the admin panel
- Backup is stored and can be downloaded

### Data Export
Available from the Reports page (Gold/Enterprise):
- Sales summary CSV
- Sales line items CSV
- Daily breakdown CSV
- Product performance CSV
- E-wallet transactions CSV
- Inventory snapshot CSV

---

## 16. Settings

**Route:** `/settings`

### Store Information
- **Store Name** — displayed in navbar and printed on receipts
- **Contact Number** — printed on receipts
- **Address** — used on receipts and reports; supports GPS auto-detection via browser geolocation + OpenStreetMap reverse geocoding
- **Business Type** — changes the POS UI labels and behavior (retail, food, pharmacy, etc.)
- **Receipt Settings** — store name, address, phone appear on printed receipts

### Business Types
The system adapts its UI labels based on business type:
- Retail store (default)
- Sari-sari store
- Food stall / restaurant
- Pharmacy / drugstore
- Hardware store
- Clothing / apparel
- And more...

### Account
- View current subscription tier and days remaining
- Link to subscription management
- View logged-in user name and role
- Sign out

### Danger Zone
- **Clear All Data** — double-confirmed deletion of all products and sales (irreversible)

---

## 17. User Management

**Route:** `/users`

Manage store staff accounts.

### Creating Users
- Name, username, PIN (hashed), role (owner/subadmin/cashier)
- Active/inactive toggle

### Subadmin Permissions
Subadmins can be granted granular permissions:
- View reports
- Manage inventory
- Manage users
- Process refunds/voids
- Access e-wallet
- And more...

### Feature Access
Per-user feature overrides allow restricting or granting specific features regardless of subscription tier.

---

## 18. Branch Management

> For full multi-branch auth and PIN details see [`docs/MULTI_BRANCH_AUTH.md`](./MULTI_BRANCH_AUTH.md)

Manage multiple store branches under one owner account.

### How it Works
- The main store's `externalId` is the HQ (e.g. `8807`)
- Branch stores have their own `externalId` (e.g. `8808`) with a separate `CustomerSubscription`
- Branches are linked via `StoreBranch` records (`mainExternalId` → `branchExternalId`)
- Every `StoreUser` has a `mainExternalId` field pointing to the HQ — this is how the system groups all users under one owner
- The `BranchSwitcher` component in the navbar lets the owner switch between branches

### Owner PIN across branches
- The owner has **one PIN** that works on all branches
- Logging in with store ID `8807` or `8808` both work with the same PIN
- PIN reset and PIN changes are automatically synced to all branch owner rows

### Cashier access across branches
- Cashiers are created once under the main store
- On login, if multiple branches exist, a **branch picker** is shown
- The cashier selects which branch they are working at for that shift
- A `CashierShift` record is created for the selected branch

### Branch Operations
- Add new branch (links an existing subscription as a branch)
- View all branches with active/inactive status
- Remove branch link

---

## 19. Subscription & Plans

**Route:** `/subscription`

### Plans
Three tiers managed in the `SubscriptionPlan` table:

| Tier | Features |
|------|----------|
| Basic | POS, inventory, basic reports, e-wallet, utang |
| Gold | + Export data, bulk upload, advanced reports, loyalty |
| Enterprise | + Market intelligence, all features |

### Payment Flow
1. Customer selects a plan on the subscription page
2. A Xendit invoice is created via `POST /api/xendit/create-invoice`
3. Customer is redirected to the Xendit payment page
4. On payment, Xendit sends a webhook to `/api/xendit/webhook`
5. The webhook updates `CustomerSubscription.status` to `active` and sets `startDate`/`endDate`
6. A welcome email is sent via SMTP

### Subscription Management
- View current plan, status, start/end dates
- Renew before expiry
- Upgrade plan

### Expiry Reminders
- A cron job (`/api/send-expiry-notice`) sends email reminders to stores expiring within 5 days
- A follow-up email is sent after expiry

---

## 20. Admin Management Panel

**Route:** `/management`  
**Access:** PIN-protected (separate from store owner PIN)

The super-admin panel for the platform operator (MOJADOO). Session lasts 8 hours.

### Overview Tab
- Total customers, active, pending, expired counts
- Monthly revenue estimate
- Subscriptions expiring within 5 days
- Recent customer signups

### Customers Tab
- Full list of all store subscriptions
- Filter by status (active/pending/expired)
- Edit subscription details, change plan, activate/deactivate
- Send welcome email, expiry notice, payment follow-up
- View subscription history

### Plans Tab
- Manage subscription plan pricing and features
- Enable/disable plans
- View how many customers are on each plan

### Affiliates Tab
- View all affiliate partners and their referral stats
- Approve/reject withdrawal requests
- View earnings history per affiliate

### Store Data Tab
- Select any store and view its products and recent sales
- Useful for support and debugging

### Visitors Tab
- Site visit analytics (IP, country, city, page, referrer, PWA vs browser)
- Useful for marketing and traffic analysis

### Expenses Tab
- Platform-level admin expenses (not store expenses)
- Categories, amounts, receipts

### Delivery Tab
- Manage global delivery banners shown on all delivery storefronts

### Backups Tab
- Trigger and download database backups

### GBits SKU Tab
- Manage e-load product SKUs for the GBits API integration

### API Keys Tab
- Configure all payment provider API keys (PayMongo, Xendit, HitPay)
- Configure SMTP email credentials
- Set the active payout provider (PayMongo / Xendit / HitPay)
- **Upload App Logo** — upload a logo image (PNG/JPG/WebP) that is stored in Cloudflare R2 and saved as `app_logo_url` in `AdminConfig`

---

## 21. PWA & Offline Support

Payroo POS is a full Progressive Web App installable on Android and iOS.

### Installation
- A PWA install prompt appears automatically on supported browsers
- On Android, it can also be installed as a Trusted Web Activity (TWA) via the `android-twa/` project

### Offline Capabilities
- Products are cached in IndexedDB (IDB) via the product store
- The service worker (`/sw.js`) caches static assets and API responses
- Sales can be queued offline and synced when connectivity is restored via the offline sync engine (`lib/offline/sync-engine.ts`)
- An offline indicator shows when the device is disconnected

### Background Sync
- After a sale, `syncProducts()` is called to refresh the product cache
- The product store uses a pub/sub pattern — components subscribe to updates and re-render when the cache changes
- Reports are invalidated after each sale so the next visit shows fresh data

### Update Management
- `PwaUpdateManager` detects when a new service worker is available and prompts the user to update

---

## 22. Technical Architecture

### Stack
| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Database | PostgreSQL via Prisma ORM |
| Auth | Custom PIN-based (no OAuth) |
| Storage | Cloudflare R2 (images) |
| Payments | Xendit, PayMongo, HitPay |
| Email | SMTP (Gmail App Password) |
| Offline | IndexedDB (idb library) |
| PWA | Next.js + custom service worker |
| UI | Tailwind CSS + shadcn/ui |
| Charts | Recharts (lazy-loaded) |
| Hosting | Cloudflare Workers (via OpenNext) |

### Database Models (key tables)
| Model | Purpose |
|-------|---------|
| `Product` | Store product catalog |
| `Sale` + `SaleItem` | Transaction records |
| `InventoryTransaction` | Stock movement audit trail |
| `StoreSettings` | Per-store configuration |
| `StoreUser` | Staff accounts |
| `CustomerSubscription` | Subscription records |
| `SubscriptionPlan` | Plan definitions |
| `EWalletTransaction` | GCash/Maya transactions |
| `UtangRecord` + `UtangPayment` | Credit tracking |
| `LoyaltyCustomer` + `LoyaltyTransaction` | Loyalty program |
| `DeliverySettings` + `DeliveryOrder` | Delivery module |
| `BillPayment` | Bill payment records |
| `CashRegister` + `CashMovement` | Cash drawer tracking |
| `StoreExpense` | Store operating expenses |
| `AdminExpense` | Platform-level expenses |
| `AuditLog` | Action audit trail |
| `DailySalesSummary` | Pre-aggregated daily stats |
| `AdminConfig` | Platform-wide config (API keys, logo) |
| `MarketData` | Anonymized market intelligence |
| `Affiliate` + `AffiliateEarning` | Affiliate program |

### API Routes
All API routes are under `/app/api/` and follow REST conventions:
- `GET` — fetch data (with `storeId` query param for store-scoped data)
- `POST` — create records
- `PATCH` — update records
- `DELETE` — delete records

### Image Upload Flow
1. Client sends `multipart/form-data` to `POST /api/upload`
2. Server uses `sharp` to resize (max 1200×1200) and convert to WebP (quality 82)
3. WebP buffer is uploaded to Cloudflare R2 via AWS S3-compatible API
4. Public URL (`https://images.payroo.xyz/{key}`) is returned to the client

### Time Handling
All dates and times use Philippine Standard Time (UTC+8):
- `toPHDateString()` — converts a Date to `YYYY-MM-DD` in PH time
- `startOfDayPH()` / `endOfDayPH()` — day boundaries in PH time
- All `DailySalesSummary` dates are stored as PH date strings

### Feature Gating
The `FeatureGate` component and `useSubscription` hook check the current store's subscription features before rendering premium content. Features are stored as a JSON blob in `CustomerSubscription.features` and can be overridden per-user in `StoreUser.allowedFeatures`.
