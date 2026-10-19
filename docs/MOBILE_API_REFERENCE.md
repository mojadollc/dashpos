# Payroo POS — Mobile API Reference

All endpoints are relative to your base URL (e.g. `https://your-domain.com`).  
All responses follow `{ data, error }` shape. HTTP errors return `{ error: string }`.

---

## Authentication

### Staff Login
```
POST /api/auth/staff
```
**Body (username + PIN):**
```json
{ "username": "cashier1", "pin": "1234" }
```
**Body (storeId + PIN — legacy):**
```json
{ "storeId": "store_abc", "pin": "1234" }
```
**Response:** `{ user: StoreUser }`

### Owner Login
```
POST /api/auth/owner
```
**Body:**
```json
{ "email": "owner@email.com", "pin": "1234" }
```

---

## Products

### Get all products (POS / offline sync)
```
GET /api/products?storeId=X&pos=1
```
Returns slim product list optimised for POS (cached server-side).

### Get products with pagination
```
GET /api/products?storeId=X&page=1&limit=20&search=cola&filter=low-stock
```
`filter`: `all` | `low-stock` | `out-of-stock`  
**Response:** `{ data, total, page, totalPages, stats? }`

### Get product by barcode
```
GET /api/products?storeId=X&barcode=123456789
```

### Create / upsert product
```
POST /api/products
```
```json
{
  "id": "optional-uuid",
  "storeId": "store_abc",
  "name": "Coke 1.5L",
  "price": 75,
  "cost": 60,
  "stock": 50,
  "category": "Beverages",
  "barcode": "123456",
  "unit": "bottle",
  "onSale": false,
  "salePrice": null,
  "imageUrl": null,
  "variants": null
}
```

### Update product
```
PATCH /api/products
```
```json
{ "id": "product-id", "stock": 100, "price": 80 }
```

### Delete product
```
DELETE /api/products?id=product-id
```

---

## Categories

### Get categories
```
GET /api/categories?storeId=X
```

### Create / upsert category
```
POST /api/categories
```
```json
{ "id": "optional-uuid", "storeId": "X", "name": "Beverages", "description": "" }
```

### Delete category
```
DELETE /api/categories?id=category-id
```

---

## Sales

### Get sales (last 7 days, max 500)
```
GET /api/sales?storeId=X
```

### Get sales by date range (max 5000)
```
GET /api/sales?storeId=X&from=2025-01-01&to=2025-01-31
```

### Get summary only (totals + status, no items)
```
GET /api/sales?storeId=X&summary=1
```

### Create sale
```
POST /api/sales
```
```json
{
  "id": "idempotency-uuid",
  "storeId": "store_abc",
  "total": 150.00,
  "profit": 30.00,
  "paymentMethod": "cash",
  "status": "completed",
  "items": [
    {
      "id": "item-uuid",
      "productId": "product-uuid",
      "productName": "Coke 1.5L",
      "quantity": 2,
      "price": 75,
      "cost": 60,
      "subtotal": 150,
      "selectedVariants": null
    }
  ]
}
```
`paymentMethod`: `cash` | `card` | `gcash` | `maya` | `utang` | `other`  
`status`: `completed` | `pending` | `cancelled` | `voided`  
Set `Idempotency-Key` header (or use `id`) to prevent duplicate sales on retry.  
Note: Only `completed` sales update the daily summary. `pending`/`cancelled`/`voided` are saved but excluded from KPIs.

### Void sale
```
PATCH /api/sales
```
```json
{
  "id": "sale-id",
  "status": "voided",
  "userId": "user-id",
  "userName": "Juan"
}
```

---

## Inventory Transactions

### Get inventory history
```
GET /api/inventory-transactions?storeId=X
GET /api/inventory-transactions?storeId=X&productId=product-id
```

### Manual stock adjustment (restock)
```
POST /api/inventory-transactions
```
```json
{
  "storeId": "X",
  "productId": "product-uuid",
  "productName": "Coke 1.5L",
  "type": "restock",
  "quantity": 50,
  "previousStock": 10,
  "newStock": 60,
  "notes": "Weekly delivery"
}
```
`type`: `restock` | `sale` | `adjustment` | `void`

---

## Reports / Dashboard

### Daily summary (fast KPIs)
```
GET /api/reports/summary?storeId=X
GET /api/reports/summary?storeId=X&from=2025-01-01&to=2025-01-31
```
**Response:**
```json
{
  "data": [{ "date": "2025-01-15", "grossSales": 5000, "netProfit": 1200, "txCount": 42, "itemsSold": 130 }],
  "totals": { "grossSales": 5000, "netProfit": 1200, "txCount": 42, "itemsSold": 130 }
}
```

---

## Cash Register

### Get register state + movements
```
GET /api/cash-register?storeId=X
```

### Open register
```
POST /api/cash-register
```
```json
{ "storeId": "X", "action": "open", "amount": 1000, "createdBy": "user-id", "notes": "Opening cash" }
```

### Close register
```
POST /api/cash-register
```
```json
{ "storeId": "X", "action": "close", "createdBy": "user-id" }
```

### Cash in / Cash out
```
POST /api/cash-register
```
```json
{ "storeId": "X", "action": "cash_in", "amount": 500, "createdBy": "user-id", "notes": "Change fund" }
```
`action`: `open` | `close` | `cash_in` | `cash_out`

---

## Utang (Credit / Receivables)

### Get all utang records
```
GET /api/utang?storeId=X
```

### Search utang by customer name (cross-store)
```
GET /api/utang?search=Juan
```

### Create utang record
```
POST /api/utang
```
```json
{
  "id": "optional-uuid",
  "storeId": "X",
  "storeName": "My Store",
  "customerName": "Juan dela Cruz",
  "customerPhone": "09171234567",
  "totalAmount": 250,
  "amountPaid": 0,
  "balance": 250,
  "status": "active",
  "dueDate": "2025-02-01",
  "notes": "",
  "items": [
    { "productId": "uuid", "productName": "Rice 5kg", "quantity": 1, "price": 250, "subtotal": 250 }
  ]
}
```

### Update utang (partial payment, status change)
```
PATCH /api/utang
```
```json
{ "id": "utang-id", "balance": 100, "status": "partial" }
```

### Delete utang
```
DELETE /api/utang?id=utang-id
```

### Get payments for a utang
```
GET /api/utang/payments?utangId=utang-id
```

### Record utang payment
```
POST /api/utang/payments
```
```json
{
  "utangId": "utang-id",
  "customerName": "Juan dela Cruz",
  "amount": 150,
  "method": "cash",
  "referenceNumber": null,
  "newBalance": 100
}
```

---

## Loyalty

### Get loyalty customers
```
GET /api/loyalty/customers?storeId=X
GET /api/loyalty/customers?storeId=X&qrCode=loyalty-abc123
```

### Create / upsert loyalty customer
```
POST /api/loyalty/customers
```
```json
{
  "id": "optional-uuid",
  "storeId": "X",
  "name": "Maria Santos",
  "phone": "09181234567",
  "qrCode": "loyalty-abc123",
  "coins": 0,
  "totalEarned": 0,
  "totalRedeemed": 0
}
```
Note: `qrCode` is auto-generated if omitted. `coins`/`totalEarned`/`totalRedeemed` default to 0 on create.

### Delete loyalty customer
```
DELETE /api/loyalty/customers?id=customer-id
```

### Earn coins
```
POST /api/loyalty/earn
```
```json
{ "customerId": "uuid", "customerName": "Maria Santos", "coins": 10, "saleTotal": 500 }
```

### Redeem coins
```
POST /api/loyalty/redeem
```
```json
{ "customerId": "uuid", "customerName": "Maria Santos", "coins": 50 }
```

### Get loyalty settings
```
GET /api/loyalty/settings?storeId=X
```

### Get loyalty rules
```
GET /api/loyalty/rules
```

### Get loyalty transactions
```
GET /api/loyalty/transactions?customerId=uuid
```

---

## Store Settings

### Get store settings
```
GET /api/store-settings?storeId=X
```

### Save store settings
```
POST /api/store-settings
```
```json
{
  "storeId": "X",
  "name": "My Sari-Sari Store",
  "address": "123 Main St",
  "phone": "09171234567",
  "businessType": "sari-sari",
  "region": "NCR",
  "province": "Metro Manila",
  "city": "Quezon City",
  "barangay": "Batasan Hills",
  "latitude": 14.6760,
  "longitude": 121.0437
}
```

---

## Store Users

### Get users for a store
```
GET /api/store-users?externalId=store_abc
```

### Create user
```
POST /api/store-users
```
```json
{
  "externalId": "store_abc",
  "name": "Juan Cashier",
  "username": "juan",
  "pin": "1234",
  "role": "cashier",
  "isActive": true
}
```
`role`: `owner` | `subadmin` | `cashier`

### Update user
```
PATCH /api/store-users
```
```json
{ "id": "user-id", "pin": "5678", "isActive": false }
```

### Delete user
```
DELETE /api/store-users?id=user-id
```

---

## Store Expenses

### Get expenses
```
GET /api/store-expenses?storeId=X
GET /api/store-expenses?storeId=X&from=2025-01-01&to=2025-01-31
```

### Create expense
```
POST /api/store-expenses
```
```json
{
  "storeId": "X",
  "title": "Electricity Bill",
  "amount": 2500,
  "category": "utilities",
  "notes": "",
  "receiptUrl": null,
  "createdBy": "user-id"
}
```
`category`: `supplies` | `utilities` | `rent` | `salaries` | `marketing` | `maintenance` | `miscellaneous`  
Note: `date` is auto-set to today in Philippine Time (UTC+8). Do not send it.

### Update expense
```
PATCH /api/store-expenses
```
```json
{ "id": "expense-id", "amount": 3000 }
```

### Delete expense
```
DELETE /api/store-expenses?id=expense-id
```

---

## Subscription

### Get subscription info
```
GET /api/subscription?externalId=store_abc
```

---

## Branches

### Get branches
```
GET /api/branches?mainExternalId=store_abc
```

---

## Audit Logs

### Get audit logs
```
GET /api/audit-logs?storeId=X
GET /api/audit-logs?storeId=X&from=2025-01-01&to=2025-01-31
```

---

## POS Sync

### Full catalog sync (initial load)
```
GET /api/pos/sync?storeId=X
```
Returns `{ updated: Product[], deleted: [], syncTimestamp: number }`.

### Incremental sync (delta only)
```
GET /api/pos/sync?storeId=X&since=<unix_ms>
```
Returns only products updated/deleted since the given timestamp.  
Response: `{ updated: Product[], deleted: string[], syncTimestamp: number }`  
Use `syncTimestamp` from the previous response as the next `since` value.

---

## Common Patterns

### Idempotent sale submission
Always generate a UUID client-side and pass it as both `id` in the body and `Idempotency-Key` header. If the network fails and you retry, the server returns the existing sale instead of creating a duplicate.

### Offline-first sync
1. Call `GET /api/pos/sync?storeId=X` on app launch to seed local cache (store the returned `syncTimestamp`).
2. On subsequent opens call `GET /api/pos/sync?storeId=X&since=<syncTimestamp>` for delta updates only.
3. Queue sales locally when offline.
4. On reconnect, flush queue via `POST /api/sales` with idempotency keys.
5. Call `GET /api/sales?storeId=X&summary=1` to reconcile totals.

### Date format
All `from` / `to` query params use `YYYY-MM-DD` in **Philippine Time (UTC+8)**.

### Auth header (API key routes)
Some management endpoints require `x-api-key` header. Get the key from store settings.
