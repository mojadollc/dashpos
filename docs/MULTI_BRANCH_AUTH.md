# Multi-Branch Authentication & PIN Management

> Payroo POS · Built by MOJADOO

---

## Table of Contents

1. [Overview](#1-overview)
2. [How Branches Are Structured in the Database](#2-how-branches-are-structured-in-the-database)
3. [Owner PIN — How It Works Across Branches](#3-owner-pin--how-it-works-across-branches)
4. [Owner Login Flow](#4-owner-login-flow)
5. [Forgot PIN — Reset Flow](#5-forgot-pin--reset-flow)
6. [Changing PIN from User Management](#6-changing-pin-from-user-management)
7. [Cashier / Staff Login Flow](#7-cashier--staff-login-flow)
8. [Cashier Branch Picker](#8-cashier-branch-picker)
9. [Session Management](#9-session-management)
10. [Standard Rules Summary](#10-standard-rules-summary)
11. [Common Issues & Fixes](#11-common-issues--fixes)

---

## 1. Overview

Payroo POS supports **multi-branch stores** — one owner account can manage multiple store branches, each with its own `storeId` (externalId). The system is designed so that:

- The **owner uses one single PIN** that works on all branches
- **Cashiers are created once** and can log into any branch under the same HQ
- **PIN reset applies to all branches** simultaneously — no need to reset per branch
- The **branch picker** appears automatically when a cashier has access to multiple branches

---

## 2. How Branches Are Structured in the Database

### Key tables

| Table | Role |
|-------|------|
| `CustomerSubscription` | One record per store/branch. The **main store** is the HQ. |
| `StoreBranch` | Links branch stores back to the HQ via `mainExternalId` |
| `StoreUser` | Staff/owner accounts. `mainExternalId` links them to the HQ group |

### Example: Store with 2 branches

```
CustomerSubscription
  externalId = 8807  ← Main / HQ store
  externalId = 8808  ← Branch store

StoreBranch
  mainExternalId = 8807
  branchExternalId = 8808
  branchName = "Branch 1"

StoreUser (owner)
  externalId = 8807       ← registered under main store
  mainExternalId = 8807   ← HQ reference
  role = owner
  pin = 1234

StoreUser (owner — branch copy)
  externalId = 8808       ← registered under branch
  mainExternalId = 8807   ← still points to HQ
  role = owner
  pin = 1234              ← MUST always match main store PIN
```

### The `mainExternalId` field is the key

Every `StoreUser` has a `mainExternalId` that points to the HQ store. This is how the system knows which users belong to the same owner group, regardless of which branch they are assigned to.

---

## 3. Owner PIN — How It Works Across Branches

**One PIN, all branches.** The owner should never need a different PIN per branch.

When the PIN is set or changed, the system updates **all** `StoreUser` rows where:
- `role = owner`
- `mainExternalId = <HQ store ID>`

This covers the main store and every branch under it.

### PIN sync happens in 3 places:

1. **Forgot PIN reset** (`/api/reset-owner-pin`) — updates all owner rows via `mainExternalId`
2. **User Management PIN change** (`/api/store-users PATCH`) — syncs new PIN to all other owner rows under the same `mainExternalId`
3. **Admin panel manual edit** — same PATCH endpoint, same sync logic

---

## 4. Owner Login Flow

The owner can log in using either their **email** or any of their **store IDs** (8807 or 8808).

### Login with email

```
POST /api/auth/owner
{ email: "owner@email.com", pin: "1234" }
```

1. Find `CustomerSubscription` where `ownerEmail = email`
2. Get `sub.externalId` (the main store ID)
3. Find `StoreUser` where `externalId = sub.externalId AND role = owner AND pin = 1234`
4. Create session → redirect to `/pos`

### Login with store ID (main store — e.g. 8807)

```
POST /api/auth/owner
{ email: "8807", pin: "1234" }
```

1. Detected as numeric → direct `StoreUser` lookup: `externalId = 8807 AND role = owner AND pin = 1234`
2. Create session → redirect to `/pos`

### Login with branch store ID (e.g. 8808)

```
POST /api/auth/owner
{ email: "8808", pin: "1234" }
```

1. Detected as numeric → try `StoreUser WHERE externalId = 8808 AND role = owner AND pin = 1234`
2. If not found → look up `StoreBranch WHERE branchExternalId = 8808` → get `mainExternalId = 8807`
3. Try `StoreUser WHERE mainExternalId = 8807 AND role = owner AND pin = 1234`
4. Found → create session scoped to store `8808` → redirect to `/pos`

This means the owner can type **any of their store IDs** and the same PIN will work.

---

## 5. Forgot PIN — Reset Flow

### How to trigger

On the login page, click **"Forgot PIN?"** → enter the owner's registered email → click **"Send Reset PIN"**.

### What happens server-side (`/api/reset-owner-pin`)

1. Find `CustomerSubscription` by `ownerEmail` → get `mainStoreId = sub.externalId`
2. Generate a random 4-digit temporary PIN
3. Update PIN for **all** `StoreUser` rows where `mainExternalId = mainStoreId AND role = owner`
4. Fallback: also update rows where `externalId = mainStoreId AND role = owner AND mainExternalId = ""` (covers old records with blank `mainExternalId`)
5. Delete **all** active sessions for all those owner rows (forces re-login on all devices)
6. Fetch all branch names from `StoreBranch` for the email body
7. Send one email listing all store IDs and the new PIN

### Email contents

The reset email includes:
- The new temporary PIN (large, prominent display)
- **A list of all store IDs** the owner can use to login (e.g. 8807 — Main Store, 8808 — Branch 1)
- A note that the PIN works on **all** stores
- A direct link to `/login`
- Instructions to change the PIN after logging in

### After receiving the reset email

1. Go to `https://payroo.xyz/login`
2. Select **Owner** tab
3. Enter any store ID (8807 or 8808) **or** the registered email
4. Enter the temporary PIN from the email
5. Log in successfully
6. Go to **User Management** → edit your user → set a new permanent PIN

---

## 6. Changing PIN from User Management

**Route:** `/users`

1. Owner logs in → goes to `/users`
2. Finds their own user record → clicks Edit
3. Enters a new PIN → saves

### What happens server-side (`/api/store-users PATCH`)

1. Updates the PIN on the target `StoreUser` row
2. **Automatically syncs** the new PIN to all other `StoreUser` rows where `mainExternalId = same AND role = owner`
3. Deletes all active sessions for the edited user (forces re-login)

This means changing the PIN on the main store (8807) automatically updates the branch (8808) owner row too.

---

## 7. Cashier / Staff Login Flow

Cashiers log in using **username + PIN** (not email).

```
POST /api/auth/staff
{ username: "maria", pin: "5678" }
```

### Lookup logic

1. Try exact match: `StoreUser WHERE externalId = storeId AND username = maria AND pin = 5678`
2. If not found → cross-branch match: `StoreUser WHERE username = maria AND pin = 5678 AND isActive = true`

This means a cashier created under the main store (8807) can also log into branch (8808) — the system finds them by username + PIN regardless of which store ID they type.

### Cashier creation best practice

Create cashiers under the **main store's `externalId`** with `mainExternalId` set to the same main store ID. This ensures they appear in the branch picker for all branches.

```
StoreUser (cashier)
  externalId = 8807       ← assign to main store
  mainExternalId = 8807   ← HQ reference
  username = maria
  pin = 5678
  role = cashier
```

The cashier can then log into 8807 or 8808 — the branch picker will show both options.

---

## 8. Cashier Branch Picker

When a cashier logs in and the system detects **multiple active branches** under their `mainExternalId`, a **branch picker screen** is shown before entering the POS.

### Branch picker flow

1. Cashier enters username + PIN → server validates credentials
2. Server fetches all `StoreBranch` records where `mainExternalId = user.mainExternalId`
3. If branches exist → returns a `branches` array to the client
4. Client shows the branch picker screen
5. Cashier taps their branch → session is scoped to that branch's `storeId`
6. A `CashierShift` record is created for the selected branch
7. Redirected to `/pos` with the correct store context

### Branch list shown to cashier

- **Main Store** (always first) — the HQ store
- **Branch 1, Branch 2, ...** — all active branches from `StoreBranch`

If there is only one store (no branches), the picker is skipped and the cashier goes directly to `/pos`.

---

## 9. Session Management

### Session token

On successful login, a `UserSession` row is created in the database:

```
UserSession
  token     = <uuid>       ← stored in localStorage as pos_session_token
  userId    = <StoreUser.id>
  expiresAt = now + 180 days
  lastSeenAt = now
```

The token is the only thing stored in `localStorage`. No sensitive user data is stored client-side.

### Session verification

Every 60 minutes (and on tab visibility change), the client calls:

```
GET /api/auth/verify?token=<token>
```

- Returns `{ valid: true, user: {...} }` → session extended, user data refreshed
- Returns `{ valid: false }` → session deleted or expired → redirect to `/login`
- Returns `{ error: "server_error" }` (503) → DB unavailable → **stay logged in**, retry in 10 minutes

### Session invalidation

Sessions are deleted from the DB in these cases:
- **Logout** — `POST /api/auth/logout` deletes the session row immediately
- **PIN reset** — all sessions for all owner rows are deleted
- **PIN change** — all sessions for the edited user are deleted
- **Admin deactivates user** — sessions are deleted on next verify (user.isActive = false)

### Startup grace period

On app start (cold boot), the system waits **5 minutes** before ever logging out due to a failed verify. This prevents false logouts when the DB is warming up or the network is slow.

---

## 10. Standard Rules Summary

| Scenario | Behavior |
|----------|----------|
| Owner logs in with main store ID (8807) | ✅ Works with owner PIN |
| Owner logs in with branch store ID (8808) | ✅ Works with same owner PIN |
| Owner logs in with email | ✅ Works with owner PIN |
| Owner resets PIN via email | ✅ New PIN works on 8807 AND 8808 immediately |
| Owner changes PIN in User Management | ✅ Synced to all branch owner rows automatically |
| Cashier logs in — single store | ✅ Goes directly to POS |
| Cashier logs in — multiple branches | ✅ Branch picker shown, selects branch, goes to POS |
| Cashier created under main store | ✅ Can log into any branch |
| Session expires (180 days) | ✅ Redirected to login |
| DB unavailable during verify | ✅ Stays logged in, retries in 10 min |
| User deactivated by owner | ✅ Kicked out on next verify |
| PIN reset revokes all devices | ✅ All sessions deleted across all branches |

---

## 11. Common Issues & Fixes

### "Incorrect PIN" after reset — branch store ID

**Cause:** Old code only updated the main store owner row. Branch owner row had the old PIN.

**Fix (applied):** Reset now updates all owner rows via `mainExternalId`. If you still see this on an old deployment, run on the VPS:

```bash
# Check owner rows for a store group
psql $DATABASE_URL -c "SELECT id, externalId, mainExternalId, pin, updatedAt FROM store_users WHERE role='owner' AND (externalId='8807' OR mainExternalId='8807');"
```

If the PINs don't match, manually sync:

```bash
psql $DATABASE_URL -c "UPDATE store_users SET pin='<newpin>' WHERE role='owner' AND mainExternalId='8807';"
```

### "Incorrect PIN" after reset — mainExternalId is blank

**Cause:** Older owner accounts were created before `mainExternalId` was introduced and have `mainExternalId = ""`.

**Fix (applied):** The reset route has a fallback that also updates rows where `externalId = mainStoreId AND mainExternalId = ""`.

To fix permanently on the DB:

```bash
psql $DATABASE_URL -c "UPDATE store_users SET mainExternalId = externalId WHERE mainExternalId = '' AND role = 'owner';"
```

### Cashier can't see branch picker

**Cause:** Cashier's `mainExternalId` doesn't match the HQ store, or branches are marked `isActive = false`.

**Fix:** Check the cashier's `mainExternalId` and the `store_branches` table:

```bash
psql $DATABASE_URL -c "SELECT * FROM store_users WHERE username='<username>';"
psql $DATABASE_URL -c "SELECT * FROM store_branches WHERE mainExternalId='8807';"
```

### Auto-logout after a few minutes

**Cause:** Session verify was firing too frequently and treating transient DB errors as invalid sessions.

**Fix (applied):**
- Verify interval: 60 minutes (was 30)
- Cooldown: 45 minutes (was 15)
- Retry backoff after error: 10 minutes (was 2)
- Startup grace: 5 minutes (was 60 seconds)
- 503/5xx responses → stay logged in, never logout
- Double-check removed (was causing race conditions)

### PIN entry not working after failed login attempt

**Cause:** `loading` state was not cleared before returning on error, blocking the numpad.

**Fix (applied):** Both `handleOwnerSubmit` and `handleStaffSubmit` now explicitly call `setLoading(false)` and `setPin("")` before returning on error. The numpad also guards against `loading = true` on `onPointerDown`.
