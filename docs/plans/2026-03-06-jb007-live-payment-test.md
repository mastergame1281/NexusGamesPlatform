# JB007 Live Payment Test — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Configure and test the JB007 payment provider end-to-end in production for tenant `jb007`.

**Architecture:** JB007 is a redirect-based deposit-only gateway. money-matrix creates a payment via JB007 API, player pays on JB007's page, gets redirected back, then server-to-server verify confirms and credits wallet. The provider code is already integrated — we just need to activate it for the tenant and run through the flow.

**Tech Stack:** NestJS (money-matrix), TypeORM, PostgreSQL (RDS), AWS ECS, curl for manual API testing

---

### Task 1: Verify JB007 provider exists in payment_providers table

**Purpose:** Confirm the migration ran and `jb007` exists as a global provider.

**Step 1: Connect to RDS via bastion**

Follow the bastion setup from `memory/rds-access.md`. Spin up a t3.nano in public subnet, tunnel to RDS.

**Step 2: Query payment_providers**

```sql
SELECT id, code, name, is_active, supports_deposit, supports_withdrawal
FROM payment_providers
WHERE code = 'jb007';
```

Expected: One row with `is_active = true`, `supports_deposit = true`, `supports_withdrawal = false`.

Note the `id` value — you'll need it in Task 2.

**Step 3: If missing, run the migration insert manually**

```sql
INSERT INTO "payment_providers" (
  "id", "code", "name", "type",
  "supported_currencies", "supported_countries",
  "supports_deposit", "supports_withdrawal",
  "is_active", "config", "created_at", "updated_at"
) VALUES (
  uuid_generate_v4(), 'jb007', 'JB007', 'PAYMENT_GATEWAY',
  '["BDT","USD"]', '["BD"]',
  true, false, true,
  '{"baseUrl":"https://secure.jb007.cloud","timeoutMs":30000,"webhookPath":"/webhooks/jb007"}',
  NOW(), NOW()
) ON CONFLICT ("code") DO NOTHING;
```

---

### Task 2: Enable JB007 for tenant `jb007` via Admin API

**Purpose:** Create a `tenant_payment_providers` row with credentials. The admin API handles encryption automatically.

**Files (reference only):**
- Controller: `agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts`
- DTO: `agents/money-matrix/src/modules/providers/dto/tenant-provider.dto.ts`

**Step 1: Get an admin JWT token**

Log in as a super_admin or admin user for tenant `jb007` to get a Bearer token.

```bash
# Via auth-service
curl -s -X POST https://{AUTH_HOST}/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "{admin_email}", "password": "{admin_password}"}' | jq .
```

Save the `accessToken` from the response.

**Step 2: Get the JB007 provider ID**

```bash
# List all global providers
curl -s https://{MONEY_MATRIX_HOST}/api/v1/providers \
  -H "Authorization: Bearer {TOKEN}" \
  -H "X-Tenant-Id: jb007" | jq '.data[] | select(.code == "jb007") | .id'
```

Or use the `id` from the SQL query in Task 1.

**Step 3: Enable JB007 for tenant jb007**

```bash
curl -s -X POST "https://{MONEY_MATRIX_HOST}/api/v1/tenant-providers/{PROVIDER_ID}/enable" \
  -H "Authorization: Bearer {TOKEN}" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: jb007" \
  -d '{
    "credentials": {
      "apiKey": "rQ60ZxW55ktibgOTI4zKAaG7HpGsPquaa7VePixoyhpY0T3IhK",
      "baseUrl": "https://secure.jb007.cloud",
      "successUrl": "https://jb007.live",
      "cancelUrl": "https://jb007.live"
    },
    "isDefault": true,
    "priority": 1
  }' | jq .
```

Expected: `{ "success": true, "message": "Provider enabled successfully", ... }`

**Step 4: Verify it's ACTIVE**

```bash
curl -s "https://{MONEY_MATRIX_HOST}/api/v1/tenant-providers" \
  -H "Authorization: Bearer {TOKEN}" \
  -H "X-Tenant-Id: jb007" | jq .
```

Expected: JB007 provider listed with `status: "ACTIVE"`.

---

### Task 3: Initiate a test deposit

**Purpose:** Create a deposit transaction that hits JB007 API and returns a payment URL.

**Files (reference only):**
- Controller: `agents/money-matrix/src/modules/payments/payments.controller.ts` — `POST /api/v1/payments/deposit`
- DTO: `agents/money-matrix/src/modules/payments/dto/payment.dto.ts` — `InitiateDepositDto`
- Provider: `agents/money-matrix/src/modules/providers/integrations/jb007.provider.ts`

**Step 1: Get a player JWT token**

Log in as a test player on tenant `jb007`.

```bash
curl -s -X POST https://{AUTH_HOST}/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "{test_player_email}", "password": "{test_player_password}"}' | jq .
```

**Step 2: Check the player's current wallet balance**

```bash
curl -s https://{MONEY_MATRIX_HOST}/api/v1/wallets/me \
  -H "Authorization: Bearer {PLAYER_TOKEN}" | jq .
```

Note the current balance for later comparison.

**Step 3: Initiate deposit**

```bash
curl -s -X POST https://{MONEY_MATRIX_HOST}/api/v1/payments/deposit \
  -H "Authorization: Bearer {PLAYER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 100,
    "currency": "BDT",
    "paymentMethodId": "jb007"
  }' | jq .
```

Expected response includes:
- `redirectUrl` — a URL on `secure.jb007.cloud` to complete the payment
- Transaction ID in the response

Save the `redirectUrl` and `transactionId`.

**Step 4: If paymentMethodId needs to be a UUID, find it first**

```bash
curl -s "https://{MONEY_MATRIX_HOST}/api/v1/payments/methods/deposit?currency=BDT&country=BD" | jq .
```

Use the method ID for JB007 from the response.

---

### Task 4: Complete payment on JB007 and trigger callback

**Purpose:** Pay on JB007's page, capture redirect params, and POST the webhook.

**Step 1: Open payment URL in browser**

Open the `redirectUrl` from Task 3 in a browser. Complete the payment (use a small test amount like 100 BDT).

**Step 2: Capture redirect parameters**

After payment, JB007 redirects to:
```
https://jb007.live?transactionId={JB007_TXN_ID}&paymentMethod={method}&paymentAmount={amount}&paymentFee={fee}&status={COMPLETED|ERROR}
```

Copy all query parameters from the URL bar.

**Step 3: POST webhook callback to money-matrix**

```bash
curl -s -X POST "https://{MONEY_MATRIX_HOST}/api/v1/webhooks/jb007" \
  -H "Content-Type: application/json" \
  -d '{
    "transactionId": "{JB007_TXN_ID from redirect}",
    "paymentMethod": "{from redirect}",
    "paymentAmount": "{from redirect}",
    "paymentFee": "{from redirect}",
    "status": "{from redirect}",
    "meta_data": "{if present in redirect}",
    "txn": "{our_transaction_id from Task 3, if not in meta_data}"
  }' | jq .
```

Expected: `{ "received": true, "processed": true, "action": "completed", "transactionId": "..." }`

**Important:** The handler extracts our internal transaction ID from:
1. `meta_data.transactionId` (set as `TXN_{uuid}` during creation) — if JB007 returns it
2. `txn` field — fallback, pass our transaction ID from Task 3

---

### Task 5: Verify the deposit completed

**Purpose:** Confirm wallet credited, transaction marked SUCCESS.

**Step 1: Check transaction status**

```bash
curl -s "https://{MONEY_MATRIX_HOST}/api/v1/transactions/{TRANSACTION_ID}" \
  -H "Authorization: Bearer {PLAYER_TOKEN}" | jq '.status, .amount, .completedAt'
```

Expected: `status: "SUCCESS"`, `completedAt` is set.

**Step 2: Check wallet balance increased**

```bash
curl -s https://{MONEY_MATRIX_HOST}/api/v1/wallets/me \
  -H "Authorization: Bearer {PLAYER_TOKEN}" | jq .
```

Expected: Balance increased by 100 BDT (the deposit amount).

**Step 3: Check webhook log (via DB or logs)**

```bash
# Check ECS logs for money-matrix
MSYS_NO_PATHCONV=1 aws logs filter-log-events \
  --profile jamesbond-prod --region ap-south-1 \
  --log-group-name "/ecs/jamesbond-prod/money-matrix" \
  --filter-pattern "JB007" \
  --start-time $(($(date +%s) - 3600))000 \
  --max-items 20 --query 'events[*].message' 2>/dev/null
```

Look for:
- `Processing JB007 deposit: TXN_{uuid}`
- `JB007 verified: status=COMPLETED, amount=100`
- `JB007 deposit success: {uuid}`

---

### Task 6: Cleanup bastion (if used)

**Purpose:** Tear down any bastion infrastructure from Task 1.

**Step 1:** Terminate the bastion EC2 instance
**Step 2:** Delete the key pair
**Step 3:** Revoke the RDS security group inbound rule
**Step 4:** Delete the bastion security group

See `memory/rds-access.md` for full cleanup steps.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| `ProviderNotConfiguredException` | Tenant provider not enabled | Run Task 2 |
| `ProviderNotActiveException` | Status is PENDING_SETUP | Activate via `POST /:id/activate` |
| `InvalidCredentialsException` | Missing apiKey/successUrl/cancelUrl | Update credentials via `PATCH /:id` |
| `JB007 API error` | Wrong API key or baseUrl | Verify credentials match JB007 dashboard |
| Webhook returns `processed: false` | Transaction not found | Ensure `meta_data` or `txn` field maps to our transaction ID |
| Amount mismatch on verify | JB007 amount != our record | Check currency/amount consistency |
