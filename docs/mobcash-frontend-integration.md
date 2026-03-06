# MobCash Integration — Frontend Developer Prompt

## Overview

We've added **MobCash** — a feature that lets players deposit and withdraw physical cash through MobCash agents powered by NativePay. The backend is fully deployed. You need to build the frontend UI for both flows.

---

## Flow 1: MobCash Deposit (Cash → Wallet)

### How It Works (User Flow)

1. Player navigates to **Deposit > MobCash** in the app
2. Player sees their **Account Number** displayed prominently (e.g. `10002506`)
3. Player sees instructions:
   - "Visit any MobCash agent"
   - "Give the agent your Account Number and the cash amount"
   - "The agent will process the deposit and your balance will update automatically"
4. Player visits a MobCash agent offline, gives them the account number + cash
5. Agent processes it through NativePay → our backend credits the wallet automatically
6. Player returns to the app and sees the updated balance

### API Endpoint (Deposit)

No new API call is needed for deposits. The player just needs to see their account number.

#### Get Player Account Number

```
GET /api/v1/players/me
```

**Authentication:** Standard JWT Bearer token

**Response (200):**
```json
{
  "id": "player-uuid",
  "email": "player@example.com",
  "tenantId": "tenant-uuid",
  "type": "player",
  "roles": ["player"],
  "accountNumber": "10002506"
}
```

The `accountNumber` field is the 8-digit number the player gives to the MobCash agent. This endpoint is likely already called by the app for player profile — just use the `accountNumber` from the existing response.

### UI Requirements (Deposit)

#### 1. MobCash Deposit Screen
- Display the player's **Account Number** in large, bold, monospace font (e.g. `10002506`)
- "Copy Account Number" button (clipboard copy with toast confirmation)
- Step-by-step instructions:
  1. "Visit any MobCash agent near you"
  2. "Tell the agent your Account Number: **10002506**"
  3. "Hand over the cash amount you want to deposit"
  4. "Your balance will be updated automatically"
- Info note: "Deposits are processed instantly once the agent confirms your cash"

#### 2. Navigation
- Add "MobCash" option to the existing deposit methods list
- Icon suggestion: cash/banknote icon (same icon for deposit and withdrawal)

---

## Flow 2: MobCash Withdrawal (Wallet → Cash)

### How It Works (User Flow)

1. Player navigates to **Withdraw > MobCash** in the app
2. Player enters the withdrawal amount (minimum 0.01, currency defaults to BDT)
3. Player taps **"Get Cash Code"**
4. Backend debits the wallet and returns a unique code like `MBC-A3K7-Z9RQ`
5. Player sees the code prominently displayed with:
   - The code itself (large, copyable)
   - Amount withdrawn
   - Expiry countdown (code is valid for **24 hours**)
   - Instructions: "Show this code to any MobCash agent to collect your cash"
6. If the code expires unclaimed, the amount is **automatically refunded** to the player's wallet

### API Endpoint (Withdrawal)

#### `POST /api/v1/mobcash/withdraw`

**Authentication:** Standard JWT Bearer token (same as all player endpoints)

**Request:**
```json
{
  "amount": 500,
  "currency": "BDT"   // optional, defaults to "BDT"
}
```

**Success Response (200):**
```json
{
  "withdrawal_code": "MBC-A3K7-Z9RQ",
  "amount": 500,
  "currency": "BDT",
  "expires_at": "2026-03-05T11:39:31.000Z",
  "status": "registered"
}
```

**Error Responses:**

| Status | Condition | Body |
|--------|-----------|------|
| 400 | Insufficient balance | `{ "message": "Insufficient balance. Available: 200 BDT, requested: 500 BDT" }` |
| 400 | Invalid amount (<=0) | `{ "message": ["amount must be a positive number", "amount must not be less than 0.01"] }` |
| 401 | No/invalid JWT | `{ "message": "Unauthorized" }` |
| 404 | No wallet found | `{ "message": "No BDT wallet found for player" }` |

### UI Requirements (Withdrawal)

#### 1. Withdrawal Request Screen
- Amount input field (number, min 0.01)
- Currency selector (pre-selected to BDT, can be hardcoded for now)
- "Get Cash Code" button
- Show current wallet balance before submission
- Disable button while request is in-flight (loading state)

#### 2. Code Display Screen (after successful request)
- Display `withdrawal_code` in large, bold, monospace font (e.g. `MBC-A3K7-Z9RQ`)
- "Copy Code" button (clipboard copy with toast confirmation)
- Show amount and currency
- Show countdown timer from `expires_at` (e.g. "Expires in 23h 45m")
- Instruction text: "Visit any MobCash agent and show this code to collect your cash"
- Warning: "This code expires in 24 hours. If unused, your funds will be refunded automatically."
- "Done" button to go back to wallet/home

#### 3. Error Handling
- Show insufficient balance error inline with the current balance
- Network errors: show retry option
- Generic errors: show user-friendly message

#### 4. Navigation
- Add "MobCash" option to the existing withdrawal methods list

---

## General Notes

- The `status` field in the withdrawal response will be either `"registered"` (NativePay accepted it) or `"pending_registration"` (will retry). Both mean the code is valid — display it to the player either way.
- The withdrawal code format is always `MBC-XXXX-XXXX` (13 characters including dashes)
- Characters used in codes: `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O/1/I/L to avoid confusion when reading aloud)
- The wallet balance decreases immediately after a withdrawal request — this is expected
- No polling needed for either flow — deposits update the balance server-side, withdrawals are completed offline by the agent
- Account numbers are 8-digit numeric strings (e.g. `10002506`) — always display as-is, no formatting needed
