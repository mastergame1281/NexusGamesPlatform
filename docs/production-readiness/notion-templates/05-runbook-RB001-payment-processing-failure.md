# RB-001: Payment Processing Failure

**Category:** Application / Financial
**Severity:** P0-Critical
**Last Updated:** 2025-12-28
**Owner:** Money-Matrix Team / SRE
**Reviewers:** FinOps, Security, Engineering Lead

---

## 📋 Overview

**Brief Description:**
Payment transactions are failing to process successfully through the money-matrix service. This includes deposits and withdrawals via Pay2Local, Stripe, PayPal, and crypto providers. Players are unable to fund their wallets or cash out winnings.

**Impact:**
- User impact: Players cannot deposit or withdraw money (complete service disruption)
- Business impact: **CRITICAL** - Direct revenue loss, customer trust erosion
- Affected services: money-matrix, payment provider integrations, wallet service
- Affected tenants: All tenants or specific tenant (determine during investigation)

**SLA:**
- Detection to acknowledgment: < 5 minutes
- Acknowledgment to mitigation: < 15 minutes
- Total resolution time: < 30 minutes

---

## 🚨 Detection & Symptoms

### How to Detect

- **Alert name:** `PaymentSuccessRateLow`
- **Alert threshold:** Payment success rate < 95% over 5-minute window
- **Monitoring dashboard:** [Grafana - Money Matrix Dashboard](https://grafana.nexusgames.xyz/d/money-matrix)
- **PagerDuty:** Auto-page on-call SRE

### Observable Symptoms

- [ ] Spike in 5xx errors from money-matrix service
- [ ] Alert: "Payment provider health check failing"
- [ ] Kong logs showing timeouts to money-matrix
- [ ] User complaints in support channels
- [ ] Database payment records stuck in "pending" status
- [ ] Webhook callbacks from providers not received

### Verification Commands

```bash
# 1. Check money-matrix pod health
kubectl get pods -n applications -l app=money-matrix-nexusgames-service

# 2. Check recent errors in logs
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=100 | grep -i "error\|failed\|exception"

# 3. Test health endpoint
curl -I https://api.nexusgames.xyz/money/health

# 4. Check payment success rate (last 5 minutes)
# Prometheus query:
# sum(rate(payment_attempts_total{status="success"}[5m])) / sum(rate(payment_attempts_total[5m])) * 100

# 5. Check provider health endpoints
curl https://api.nexusgames.xyz/money/api/v1/provider-health/dashboard \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected Normal State:**
- All pods Running (3+ replicas)
- Health endpoint returns 200
- Payment success rate > 98%
- Provider health checks green

---

## 🔍 Investigation Steps

### Step 1: Determine Scope

**Objective:** Is this affecting all providers, all tenants, or specific subset?

**Commands:**
```bash
# Check payment failure breakdown by provider
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=500 | \
  grep "payment failed" | \
  jq -r '.provider' | sort | uniq -c

# Check affected tenants
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=500 | \
  grep "payment failed" | \
  jq -r '.tenantId' | sort | uniq -c

# Query database for failed payments (last 10 minutes)
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "
    SELECT provider_code, status, COUNT(*) as count
    FROM payments
    WHERE created_at > NOW() - INTERVAL '10 minutes'
    GROUP BY provider_code, status;
  "
```

**Decision Tree:**
- All providers failing → Likely money-matrix service issue (Step 2)
- Single provider failing → Provider-specific issue (Step 3)
- Single tenant failing → Tenant configuration issue (Step 4)
- Specific payment method failing → Payment method issue (Step 5)

---

### Step 2: Check Money-Matrix Service Health

**Objective:** Verify service is healthy and can accept requests

**Commands:**
```bash
# Check pod status and restarts
kubectl get pods -n applications -l app=money-matrix-nexusgames-service -o wide

# Check HPA scaling
kubectl get hpa -n applications money-matrix-nexusgames-service

# Check CPU/Memory usage
kubectl top pods -n applications -l app=money-matrix-nexusgames-service

# Check for OOMKilled events
kubectl get events -n applications --field-selector reason=OOMKilled | grep money-matrix

# Check container logs for crashes
kubectl logs -n applications -l app=money-matrix-nexusgames-service --previous --tail=50

# Check database connectivity
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=100 | \
  grep -i "database\|postgres\|connection"
```

**Red Flags:**
- Pods in CrashLoopBackOff
- Recent OOMKilled events
- CPU/Memory at limit
- Database connection errors
- "Pool is draining" errors

---

### Step 3: Check Payment Provider Status

**Objective:** Verify external payment providers are operational

**Commands:**
```bash
# Get admin token
ADMIN_TOKEN="<generate from /money/api/v1/auth/login>"

# Check Pay2Local provider status
curl -s https://api.nexusgames.xyz/money/api/v1/provider-health/dashboard \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.[] | select(.provider_code=="pay2local")'

# Check provider credentials for tenant
curl -s "https://api.nexusgames.xyz/money/api/v1/tenant-providers?tenantId=<tenant-id>" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | \
  jq '.[] | select(.provider.code=="pay2local") | {status, lastHealthCheck}'

# Test Pay2Local API directly (if credentials available)
# NOTE: Use caution - this creates real API calls
curl -X POST https://api.pay2local.com/api/v1/payment/status \
  -H "Content-Type: application/json" \
  -H "X-Authorization-Access: <access-key>" \
  -H "X-Authorization-Public: <public-key>" \
  -d '{"request_id": "health-check-test"}'
```

**Common Provider Issues:**
- Provider API down (check status page: pay2local.com/status)
- Credentials expired or invalid
- Rate limiting (429 responses)
- IP whitelist issues
- Provider scheduled maintenance

**Stripe/PayPal:**
```bash
# Check Stripe status
curl https://status.stripe.com/api/v2/status.json

# Check PayPal status
curl https://www.paypal-status.com/api/v2/status.json
```

---

### Step 4: Check Tenant Configuration

**Objective:** Verify tenant has valid payment provider credentials

**Commands:**
```bash
TENANT_ID="<affected-tenant-id>"
ADMIN_TOKEN="<admin-token>"

# Get tenant payment provider configuration
curl -s "https://api.nexusgames.xyz/money/api/v1/tenant-providers?tenantId=$TENANT_ID" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq

# Check for PROVIDER_NOT_CONFIGURED errors
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=500 | \
  grep "PROVIDER_NOT_CONFIGURED" | grep "$TENANT_ID"

# Check for CREDENTIAL_VALIDATION_FAILED
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=500 | \
  grep "CREDENTIAL_VALIDATION_FAILED" | grep "$TENANT_ID"

# Verify credentials in database (encrypted)
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "
    SELECT tp.id, tp.tenant_id, p.code, tp.status, tp.credentials IS NOT NULL as has_creds
    FROM tenant_payment_providers tp
    JOIN payment_providers p ON tp.provider_id = p.id
    WHERE tp.tenant_id = '$TENANT_ID';
  "
```

**Common Configuration Issues:**
- Tenant provider status is INACTIVE or PENDING_SETUP
- Credentials missing or corrupted
- Credentials expired (not rotated)
- Wrong API endpoint configured

---

### Step 5: Check Database & Queue Health

**Objective:** Verify database and Kafka are operational

**Commands:**
```bash
# Check database connection pool
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=200 | \
  grep -i "pool\|connection\|timeout"

# Test database connectivity
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM payments WHERE created_at > NOW() - INTERVAL '1 hour';"

# Check Kafka consumer lag (if using Kafka for async processing)
kubectl exec -it kafka-0 -n messaging -- kafka-consumer-groups.sh \
  --bootstrap-server kafka:9092 \
  --group money-matrix-consumer \
  --describe

# Check Redis connectivity (if used for caching/sessions)
kubectl run redis-temp --rm -i --restart=Never --image=redis:7 -n applications -- \
  redis-cli -h redis-service -p 6379 PING
```

**Database Issues:**
- Connection pool exhausted (max_connections reached)
- Slow queries causing timeouts
- Database CPU > 90%
- Lock contention

**Kafka Issues:**
- Consumer lag > 10,000 messages
- Broker down
- Network partition

---

## 🛠️ Mitigation Steps

### Immediate Actions

#### Option A: Restart Money-Matrix Pods (Most Common)

**When to use:** Transient errors, memory leaks, connection pool issues

```bash
# Rolling restart to avoid downtime
kubectl rollout restart deployment/money-matrix-nexusgames-service -n applications

# Monitor rollout (should complete in 2-3 minutes)
kubectl rollout status deployment/money-matrix-nexusgames-service -n applications

# Verify health after restart
curl https://api.nexusgames.xyz/money/health
sleep 10
curl https://api.nexusgames.xyz/money/api/v1/payments/health -H "Authorization: Bearer $TOKEN"
```

**Expected Recovery Time:** 2-5 minutes

---

#### Option B: Scale Up Replicas

**When to use:** High load, resource exhaustion

```bash
# Check current replica count
kubectl get deployment money-matrix-nexusgames-service -n applications

# Scale up to handle load
kubectl scale deployment/money-matrix-nexusgames-service -n applications --replicas=8

# Verify scaling
kubectl get pods -n applications -l app=money-matrix-nexusgames-service -w
```

**Expected Recovery Time:** 1-2 minutes

---

#### Option C: Provider-Specific Bypass (Emergency Only)

**When to use:** Single provider down, need to route to backup

```bash
# Disable failing provider temporarily (e.g., Pay2Local)
# This requires database update - USE CAUTION
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "
    UPDATE tenant_payment_providers
    SET status = 'MAINTENANCE'
    WHERE provider_id = (SELECT id FROM payment_providers WHERE code = 'pay2local');
  "

# Notify tenants to use alternative provider (Stripe, PayPal)
# Post to status page: "Pay2Local temporarily unavailable, please use Stripe/PayPal"
```

**Recovery:** Re-enable provider once issue resolved

```bash
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "
    UPDATE tenant_payment_providers
    SET status = 'ACTIVE'
    WHERE provider_id = (SELECT id FROM payment_providers WHERE code = 'pay2local');
  "
```

**Expected Recovery Time:** Immediate (but impacts user experience)

---

#### Option D: Rollback Recent Deployment

**When to use:** Issue started after recent deployment

```bash
# Check deployment history
kubectl rollout history deployment/money-matrix-nexusgames-service -n applications

# Rollback to previous version
kubectl rollout undo deployment/money-matrix-nexusgames-service -n applications

# Monitor rollback
kubectl rollout status deployment/money-matrix-nexusgames-service -n applications
```

**Expected Recovery Time:** 3-5 minutes

---

### Validation After Mitigation

```bash
# 1. Test deposit flow
TOKEN="<player-token>"
curl -X POST https://api.nexusgames.xyz/money/api/v1/payments/deposit \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 10,
    "currency": "BDT",
    "paymentMethod": "bkash"
  }'

# Expected: 200 OK with payment_url

# 2. Check error rate dropped
# Prometheus: rate(payment_attempts_total{status="failed"}[5m])

# 3. Verify no more error logs
kubectl logs -n applications -l app=money-matrix-nexusgames-service --tail=50 --since=2m | grep ERROR

# 4. Check payment success rate recovered
# Should be > 98%

# 5. Test withdrawal flow (if applicable)
curl -X POST https://api.nexusgames.xyz/money/api/v1/payments/withdraw \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 5,
    "currency": "BDT"
  }'
```

---

## 🔧 Root Cause Analysis

### Common Root Causes

1. **Database Connection Pool Exhausted**
   - **Symptom:** "Pool is draining" errors, connection timeouts
   - **Fix:** Restart pods, implement PgBouncer, increase pool size
   - **Prevention:** Connection leak detection, proper connection closing

2. **Pay2Local API Credentials Expired**
   - **Symptom:** 401/403 errors from Pay2Local
   - **Fix:** Update credentials in database via admin API
   - **Prevention:** Credential rotation reminders, automated testing

3. **Provider API Outage**
   - **Symptom:** Timeouts, provider status page shows incident
   - **Fix:** Wait for provider to recover, switch to backup provider
   - **Prevention:** Multi-provider failover, circuit breaker pattern

4. **Memory Leak in Money-Matrix**
   - **Symptom:** OOMKilled events, memory usage climbing
   - **Fix:** Restart pods, deploy memory leak fix
   - **Prevention:** Memory profiling, leak detection

5. **Rate Limiting by Provider**
   - **Symptom:** 429 errors, "Too many requests"
   - **Fix:** Implement exponential backoff, request queuing
   - **Prevention:** Monitor API usage, implement caching

---

## 🔄 Permanent Fix

### Short-Term (Hours)

- [ ] Implement PgBouncer connection pooling
- [ ] Add circuit breaker for provider API calls
- [ ] Increase memory limits for money-matrix pods
- [ ] Add retry logic with exponential backoff

### Long-Term (Days/Weeks)

- [ ] Implement PaymentProviderFactory (DONE - see plan)
- [ ] Add comprehensive payment provider health monitoring
- [ ] Implement automatic failover to backup provider
- [ ] Add end-to-end payment flow tests in CI/CD
- [ ] Implement chaos engineering tests (kill provider connections)

### Preventive Measures

- [ ] Add monitoring for provider credential expiration (alert 7 days before)
- [ ] Implement automated provider health checks every 5 minutes
- [ ] Add Grafana dashboard for payment success rate by provider
- [ ] Create load tests simulating high payment volume
- [ ] Document provider API SLAs and incident history

---

## 📞 Escalation Path

**Escalation Trigger:**
- Unable to mitigate within 15 minutes
- Multiple providers failing simultaneously
- Data integrity concerns (duplicate charges, lost transactions)
- Financial loss exceeds $X threshold

**Escalation Contacts:**

| Level | Role | Contact | Availability |
|-------|------|---------|--------------|
| L1 | On-call SRE | #incidents Slack / PagerDuty | 24/7 |
| L2 | Money-Matrix Team Lead | @lead-engineer Slack / Phone: +XXX | 24/7 |
| L3 | CTO | @cto Slack / Phone: +XXX | Emergency only |

**External Contacts:**
- **Pay2Local Support:** support@pay2local.com / +XXX (24/7)
- **Stripe Support:** https://support.stripe.com (create ticket)
- **Azure Database Support:** Azure Portal → Support ticket (Priority: Critical)

---

## 📊 Communication Plan

### Internal Communication

**During Incident:**
1. Post in #incidents Slack: "🚨 P0: Payment processing failure. Investigating..."
2. Update every 10 minutes with status
3. Tag relevant teams: @money-matrix-team @sre-team

**After Mitigation:**
1. Post in #incidents: "✅ RESOLVED: Payment processing restored. RCA to follow."
2. Schedule post-mortem meeting within 24 hours

### External Communication

**To Tenants:**
- Use status page: status.nexusgames.xyz
- Template: "We are experiencing issues with payment processing. Our team is actively working on a resolution. ETA: XX minutes."

**After Resolution:**
- Update status page: "Payment processing has been fully restored. We apologize for the inconvenience."

---

## 📎 Related Resources

- **Monitoring Dashboard:** https://grafana.nexusgames.xyz/d/money-matrix
- **Service Documentation:** [Money-Matrix README](../../agents/money-matrix/README.md)
- **Architecture Diagram:** [Payment Flow Diagram](../architecture/payment-flow.png)
- **Related Runbooks:**
  - RB-003: Database Connection Exhaustion
  - RB-011: Provider Webhook Callback Failure
- **Slack Channels:** #incidents, #money-matrix-alerts
- **Pay2Local Docs:** https://pay2local.com/docs/api

---

## 📝 Incident History

| Date | Severity | Duration | Root Cause | Preventive Actions |
|------|----------|----------|------------|-------------------|
| TBD | P0 | TBD | TBD | TBD |

---

## ✅ Runbook Testing

**Last Tested:** Never (new runbook)
**Next Test Date:** TBD
**Test Environment:** Staging

**Testing Plan:**
1. Simulate Pay2Local API failure in staging
2. Trigger alert
3. Follow runbook steps
4. Measure time to detect, mitigate, resolve
5. Update runbook based on findings

---

**Document Version:** 1.0
**Change Log:**
- 2025-12-28: Initial creation based on Pay2Local multi-tenant implementation
