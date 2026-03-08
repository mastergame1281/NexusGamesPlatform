# JB007Cloud Payment Provider — Frontend Integration Guide

## Overview

JB007Cloud is a new payment provider alongside Pay2Local for Bangladesh (BDT) payments. It supports both **deposit** and **withdrawal**. Both flows are redirect/callback-based — the frontend captures callback params and relays them to our backend webhook.

**Base API**: `https://api.jb007.live/api/v1` (money-matrix)
**Auth**: Bearer token in `Authorization` header (player JWT)

---

## 1. Available Payment Methods

The backend already returns JB007Cloud as a payment method. Use the existing endpoints:

```
GET /api/v1/payments/methods/deposit?currency=BDT&country=BD
GET /api/v1/payments/methods/withdrawal?currency=BDT&country=BD
```

JB007Cloud will appear in the response with `code: "jb007"`. Use the returned `id` as `paymentMethodId` in deposit/withdrawal requests.

---

## 2. Deposit Flow

### Step 1: Initiate Deposit

```
POST /api/v1/payments/deposit
Authorization: Bearer <player_token>
Content-Type: application/json

{
  "amount": 500,
  "currency": "BDT",
  "paymentMethodId": "<jb007_method_id>"
}
```

**Response:**

```json
{
  "transactionId": "uuid-here",
  "status": "AUTHORIZED",
  "amount": "500",
  "currency": "BDT",
  "requiresAction": true,
  "actionType": "redirect",
  "redirectUrl": "https://secure.jb007.cloud/api/execute/abc123..."
}
```

### Step 2: Redirect Player

Open `redirectUrl` in the browser (same tab or new window). The player completes payment on JB007Cloud's hosted page.

### Step 3: Handle Redirect Back

After payment, JB007Cloud redirects the player back to:

```
https://jb007.live?transactionId=<jb007_txn_id>&paymentMethod=bkash&paymentAmount=500&paymentFee=0&status=COMPLETED
```

Or on cancel:

```
https://jb007.live?transactionId=<jb007_txn_id>&paymentMethod=bkash&paymentAmount=500&paymentFee=0&status=ERROR
```

### Step 4: Relay Callback to Backend

**This is critical.** The frontend MUST capture the query params and POST them to our webhook:

```
POST /api/v1/webhooks/jb007
Content-Type: application/json

{
  "transactionId": "<from query param>",
  "paymentMethod": "<from query param>",
  "paymentAmount": "<from query param>",
  "paymentFee": "<from query param>",
  "status": "<from query param>",
  "metadata": "{\"transactionId\":\"TXN_<our_transaction_id>\"}"
}
```

**Note:** The `metadata` field should contain our `transactionId` from Step 1 (prefixed with `TXN_`). If JB007Cloud doesn't return metadata in the redirect, pass it as the `txn` field instead:

```json
{
  "transactionId": "<jb007_txn_id>",
  "status": "COMPLETED",
  "txn": "<our_transactionId_from_step1>"
}
```

**Response:**

```json
{
  "received": true,
  "processed": true,
  "action": "completed",
  "transactionId": "uuid-here"
}
```

### Step 5: Show Result

After the webhook call, check transaction status:

```
GET /api/v1/payments/<transactionId>/status
Authorization: Bearer <player_token>
```

Display success/failure based on `status` field (`SUCCESS` / `FAILED` / `PROCESSING`).

---

## 3. Withdrawal Flow

### Step 1: Show Withdrawal Form

The withdrawal form for JB007Cloud needs these fields:

| Field | Required | Example | Description |
|---|---|---|---|
| amount | Yes | 500 | Withdrawal amount in BDT |
| walletName | Yes | bkash | Mobile wallet provider |
| userMobile | Yes | 01712345678 | Player's wallet mobile number |

**Wallet options to display:**

| Code | Display Name |
|---|---|
| `bkash` | bKash |
| `nagad` | Nagad |
| `rocket` | Rocket |
| `upay` | Upay |

### Step 2: Initiate Withdrawal

```
POST /api/v1/payments/withdrawal
Authorization: Bearer <player_token>
Content-Type: application/json

{
  "amount": 500,
  "currency": "BDT",
  "paymentMethodId": "<jb007_method_id>",
  "withdrawalDetails": {
    "walletName": "bkash",
    "userMobile": "01712345678"
  }
}
```

**Response:**

```json
{
  "transactionId": "uuid-here",
  "status": "PENDING",
  "amount": "500",
  "currency": "BDT"
}
```

The withdrawal goes through an approval flow (auto-approve or manual review). Status will be `PENDING` initially.

### Step 3: Handle Withdrawal Callback

After JB007Cloud processes the withdrawal, they redirect to:

**Success:**
```
https://jb007.live/success?transactionId=WD_<uuid>&wallet=bkash&Amount=500&mobile=01712345678&status=pending
```

**Cancel/Failed:**
```
https://jb007.live/cancel?transactionId=WD_<uuid>&wallet=bkash&Amount=500&mobile=01712345678&status=pending
```

The frontend MUST capture these query params and POST to our webhook:

```
POST /api/v1/webhooks/jb007
Content-Type: application/json

{
  "transactionId": "<WD_uuid from query param>",
  "wallet": "<from query param>",
  "Amount": "<from query param>",
  "mobile": "<from query param>",
  "status": "completed"
}
```

**Important:** JB007Cloud returns `status=pending` in the redirect URL for both success and cancel. The actual final status comes later. For the webhook call:
- If redirect was to `/success` path, send `"status": "completed"`
- If redirect was to `/cancel` path, send `"status": "failed"`

### Step 4: Poll Transaction Status

Withdrawal processing is async. Poll the status endpoint:

```
GET /api/v1/payments/<transactionId>/status
Authorization: Bearer <player_token>
```

| Status | Meaning | UI Action |
|---|---|---|
| `PENDING` | Awaiting approval | Show "Pending approval" |
| `PROCESSING` | Approved, sent to JB007Cloud | Show "Processing..." |
| `SUCCESS` | Completed | Show "Withdrawal successful" |
| `FAILED` | Failed/rejected | Show error, funds returned to wallet |

---

## 4. Route Setup

The frontend needs to handle these callback routes:

| Route | Purpose |
|---|---|
| `https://jb007.live` (root with query params) | Deposit callback from JB007Cloud |
| `https://jb007.live/success` | Withdrawal success callback |
| `https://jb007.live/cancel` | Withdrawal cancel/failed callback |

All three routes should:
1. Parse query parameters
2. POST them to `/api/v1/webhooks/jb007`
3. Redirect player to the appropriate result page

### Example: Callback Handler (React/Next.js)

```typescript
// pages/success.tsx or app/success/page.tsx (also for root and /cancel)
import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

export default function PaymentCallback() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState('processing');

  useEffect(() => {
    const relayCallback = async () => {
      const params: Record<string, string> = {};
      searchParams.forEach((value, key) => {
        params[key] = value;
      });

      // Detect if this is a withdrawal (WD_ prefix) or deposit
      const txnId = params.transactionId || '';
      const isWithdrawal = txnId.startsWith('WD_');
      const isCancel = window.location.pathname === '/cancel';

      // For withdrawals, override status based on redirect path
      if (isWithdrawal) {
        params.status = isCancel ? 'failed' : 'completed';
      }

      try {
        const res = await fetch('/api/v1/webhooks/jb007', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const data = await res.json();

        if (data.processed && data.action === 'completed') {
          setStatus('success');
        } else if (data.action === 'pending') {
          setStatus('pending');
        } else {
          setStatus('failed');
        }
      } catch {
        setStatus('error');
      }
    };

    relayCallback();
  }, [searchParams]);

  // Render appropriate UI based on status
  return <PaymentResultPage status={status} />;
}
```

---

## 5. Differentiating Pay2Local vs JB007Cloud

Both providers serve BDT/Bangladesh. The frontend should display both as options:

| Provider | Code | Deposit | Withdrawal | Form Fields (Withdrawal) |
|---|---|---|---|---|
| Pay2Local | `pay2local` | QR / Agent / API | Yes | bankType, serviceType, custPhone |
| JB007Cloud | `jb007` | Redirect | Yes | walletName, userMobile |

**Key difference:** JB007Cloud withdrawal form is simpler — just wallet type + mobile number. No service type selection needed.

---

## 6. Error Handling

| Error | Cause | UI Action |
|---|---|---|
| `"This payment method does not support deposits"` | Wrong method ID | Check `paymentMethodId` |
| `"This payment method does not support withdrawals"` | Method not enabled | Migration may not have run |
| `"Insufficient balance"` | Not enough funds | Show balance, suggest lower amount |
| `"Complete wagering requirements"` | Active bonus wagering | Show wagering progress |
| `"Player not eligible"` | Account restrictions | Show eligibility message |
| Webhook returns `processed: false` | Transaction ID mismatch | Ensure `txn` field is passed correctly |

---

## 7. Testing Checklist

- [ ] Deposit: JB007Cloud appears in deposit methods list
- [ ] Deposit: Redirect to JB007Cloud payment page works
- [ ] Deposit: Callback relay to webhook endpoint works
- [ ] Deposit: Player wallet balance increases after success
- [ ] Withdrawal: JB007Cloud appears in withdrawal methods list
- [ ] Withdrawal: Form collects walletName + userMobile
- [ ] Withdrawal: Initiate returns PENDING status
- [ ] Withdrawal: Success callback relay works
- [ ] Withdrawal: Cancel/failed callback releases funds
- [ ] Withdrawal: Transaction status polling shows correct states
- [ ] Both: Works alongside Pay2Local without conflicts
