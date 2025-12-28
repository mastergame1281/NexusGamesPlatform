# 📚 Runbook Template

**Use this template for all operational runbooks**

---

# RB-XXX: [Incident Title]

**Category:** [Infrastructure / Application / Database / Security / Network]
**Severity:** [P0-Critical / P1-High / P2-Medium / P3-Low]
**Last Updated:** YYYY-MM-DD
**Owner:** [Team/Person]
**Reviewers:** [List]

---

## 📋 Overview

**Brief Description:**
One-paragraph summary of what this incident is and when it occurs.

**Impact:**
- User impact: [e.g., "Players cannot login", "Payments fail"]
- Business impact: [e.g., "Revenue loss", "Reputational damage"]
- Affected services: [List services]
- Affected tenants: [All / Specific tenants]

---

## 🚨 Detection & Symptoms

### How to Detect

- Alert name: `[Alert name from monitoring system]`
- Alert threshold: [e.g., "Error rate > 5% for 5 minutes"]
- Monitoring dashboard: [Link to Grafana dashboard]

### Observable Symptoms

- [ ] Symptom 1: [e.g., "5xx errors in Kong logs"]
- [ ] Symptom 2: [e.g., "Database connection pool exhausted"]
- [ ] Symptom 3: [e.g., "Pod restart loops"]
- User-reported symptoms: [e.g., "Cannot complete checkout"]

### Verification Commands

```bash
# Check if alert is genuine
kubectl get pods -n applications -l app=[service-name]
kubectl logs -n applications -l app=[service-name] --tail=50 | grep ERROR

# Check service health
curl -I https://api.nexusgames.xyz/[service]/health

# Check metrics
# [Prometheus query or Grafana dashboard link]
```

---

## 🔍 Investigation Steps

### Step 1: [Initial Triage]

**Objective:** Determine scope and severity

**Commands:**
```bash
# Check pod status
kubectl get pods -n applications -l app=[service-name]

# Check recent events
kubectl get events -n applications --sort-by='.lastTimestamp' | head -20

# Check logs for errors
kubectl logs -n applications [pod-name] --tail=100 | grep -i error
```

**What to look for:**
- Pod status (Running / CrashLoopBackOff / Error)
- Recent restart count
- Error messages in logs
- Resource pressure (OOMKilled)

**Decision:**
- If pods healthy → Proceed to Step 2
- If pods crashing → Proceed to Step 3
- If database issue → Proceed to Step 4

---

### Step 2: [Check Dependencies]

**Objective:** Verify external dependencies

**Commands:**
```bash
# Check database connectivity
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "SELECT 1;"

# Check Redis
kubectl run redis-temp --rm -i --restart=Never --image=redis:7 -n applications -- \
  redis-cli -h redis-service -p 6379 PING

# Check Kafka
kubectl exec -it kafka-0 -n messaging -- kafka-topics.sh --list --bootstrap-server kafka:9092
```

**What to look for:**
- Connection timeouts
- Authentication failures
- Network issues

---

### Step 3: [Analyze Logs]

**Objective:** Find root cause in application logs

**Commands:**
```bash
# Get logs from all replicas
kubectl logs -n applications -l app=[service-name] --tail=200 --timestamps

# Search for specific error patterns
kubectl logs -n applications -l app=[service-name] --tail=1000 | grep "ERROR\|FATAL\|WARN"

# Check for database errors
kubectl logs -n applications -l app=[service-name] --tail=500 | grep -i "postgres\|connection"

# Check structured logs (JSON)
kubectl logs -n applications [pod-name] --tail=100 | jq 'select(.level=="error")'
```

**Common Error Patterns:**
- `ECONNREFUSED` → Database/Redis not reachable
- `ETIMEDOUT` → Network timeout
- `JWT expired` → Token expiration issue
- `OOMKilled` → Memory limit exceeded
- `SQLSTATE 53300` → Database connection pool full

---

### Step 4: [Check Resource Usage]

**Objective:** Identify resource constraints

**Commands:**
```bash
# Check CPU/Memory usage
kubectl top pods -n applications -l app=[service-name]

# Check node resources
kubectl top nodes

# Describe pod for resource limits
kubectl describe pod -n applications [pod-name] | grep -A 5 "Limits\|Requests"

# Check HPA status
kubectl get hpa -n applications [service-name]
```

**Thresholds:**
- CPU > 80% → Possible CPU throttling
- Memory > 90% → Risk of OOMKill
- Disk > 85% → Risk of disk full

---

## 🛠️ Mitigation Steps

### Immediate Actions (Stop the Bleeding)

**Priority: Stop user impact within [X] minutes**

#### Option A: [Fast Recovery - Restart Pods]

**When to use:** Transient errors, memory leaks, corrupted state

```bash
# Rolling restart
kubectl rollout restart deployment/[service-name] -n applications

# Monitor rollout
kubectl rollout status deployment/[service-name] -n applications

# Verify health
curl https://api.nexusgames.xyz/[service]/health
```

**Expected Recovery Time:** 2-5 minutes

---

#### Option B: [Scale Up Resources]

**When to use:** Resource exhaustion, high load

```bash
# Increase replicas temporarily
kubectl scale deployment/[service-name] -n applications --replicas=10

# Increase resource limits (requires deployment update)
# Edit deployment YAML or use kubectl set resources
kubectl set resources deployment/[service-name] -n applications \
  --limits=cpu=2000m,memory=2Gi \
  --requests=cpu=1000m,memory=1Gi
```

**Expected Recovery Time:** 1-3 minutes

---

#### Option C: [Rollback Deployment]

**When to use:** Recent deployment caused issue

```bash
# Check rollout history
kubectl rollout history deployment/[service-name] -n applications

# Rollback to previous version
kubectl rollout undo deployment/[service-name] -n applications

# Monitor rollback
kubectl rollout status deployment/[service-name] -n applications
```

**Expected Recovery Time:** 3-5 minutes

---

#### Option D: [Emergency Bypass]

**When to use:** [Specific scenario, e.g., "Kafka unavailable"]

```bash
# [Specific emergency commands]
# Example: Disable Kafka consumer temporarily
kubectl set env deployment/[service-name] KAFKA_ENABLED=false -n applications
```

**Expected Recovery Time:** [X] minutes

**Rollback Emergency Bypass:**
```bash
kubectl set env deployment/[service-name] KAFKA_ENABLED=true -n applications
```

---

### Validation

After mitigation, verify:

- [ ] Service health endpoint returns 200
- [ ] Error rate dropped below threshold
- [ ] User-reported issues resolved
- [ ] Monitoring dashboards show green
- [ ] No pod restarts in last 5 minutes

**Validation Commands:**
```bash
# Health check
curl -s https://api.nexusgames.xyz/[service]/health | jq

# Error rate (Prometheus query)
# rate(http_requests_total{status=~"5.."}[5m])

# Check recent logs
kubectl logs -n applications -l app=[service-name] --tail=20 --since=5m
```

---

## 🔧 Root Cause Analysis (Post-Incident)

### Common Root Causes

1. **Resource Exhaustion**
   - Cause: Insufficient CPU/memory limits
   - Fix: Increase resource requests/limits
   - Prevention: Better capacity planning, load testing

2. **Database Connection Pool Full**
   - Cause: Too many concurrent connections
   - Fix: Increase pool size, implement connection pooling
   - Prevention: Connection leak detection, proper connection closing

3. **Dependency Failure**
   - Cause: Redis/Kafka/External API down
   - Fix: Restore dependency, implement circuit breaker
   - Prevention: Health checks, retry logic, fallback mechanisms

4. **Code Bug**
   - Cause: Null pointer, unhandled exception
   - Fix: Deploy hotfix
   - Prevention: Better testing, error handling

5. **Configuration Error**
   - Cause: Wrong env var, missing secret
   - Fix: Correct configuration
   - Prevention: Config validation, gitops review process

### Investigation Questions

- What changed recently? (deployments, config, infrastructure)
- When did the issue start?
- Is it affecting all tenants or specific ones?
- Are there any patterns in the errors?
- What was the trigger event?

---

## 🔄 Permanent Fix

### Short-Term Fix (Hours)

- [ ] Action 1: [e.g., "Increase memory limit from 1Gi to 2Gi"]
- [ ] Action 2: [e.g., "Add retry logic for database connections"]
- [ ] Action 3: [e.g., "Implement circuit breaker"]

### Long-Term Fix (Days/Weeks)

- [ ] Action 1: [e.g., "Refactor code to reduce memory usage"]
- [ ] Action 2: [e.g., "Implement connection pooling"]
- [ ] Action 3: [e.g., "Add monitoring for early detection"]
- [ ] Action 4: [e.g., "Update runbook based on learnings"]

### Preventive Measures

- [ ] Add monitoring/alerting for early detection
- [ ] Implement auto-remediation (if possible)
- [ ] Update deployment checklist
- [ ] Add integration tests for this scenario
- [ ] Load test for this edge case

---

## 📞 Escalation Path

**Escalation Trigger:**
- Unable to mitigate within [X] minutes
- Severity upgraded to P0
- Multiple services affected
- Data integrity concerns

**Escalation Contacts:**

| Level | Role | Contact | Availability |
|-------|------|---------|--------------|
| L1 | On-call SRE | [Slack channel / PagerDuty] | 24/7 |
| L2 | Engineering Lead | [Email / Phone] | 24/7 |
| L3 | CTO | [Email / Phone] | Emergency only |

**External Contacts:**
- Database vendor support: [Contact info]
- Cloud provider support: [Azure support ticket process]
- Payment provider: [Pay2Local support]

---

## 📊 Post-Mortem

**After resolving P0/P1 incidents, conduct post-mortem:**

- [ ] Schedule post-mortem meeting (within 48 hours)
- [ ] Document timeline of events
- [ ] Identify root cause
- [ ] List action items to prevent recurrence
- [ ] Share learnings with team
- [ ] Update runbook with new information

**Post-Mortem Template:** [Link to template]

---

## 📎 Related Resources

- **Monitoring Dashboard:** [Grafana link]
- **Service Documentation:** [Link]
- **Architecture Diagram:** [Link]
- **Related Runbooks:**
  - RB-XXX: [Related incident]
  - RB-YYY: [Related incident]
- **Slack Channels:**
  - #incidents
  - #[service-name]-alerts
- **Vendor Documentation:**
  - [Database docs]
  - [Cloud provider docs]

---

## 📝 Incident History

| Date | Severity | Duration | RCA Link | Preventive Actions Taken |
|------|----------|----------|----------|--------------------------|
| YYYY-MM-DD | P1 | 45 min | [Link] | Increased resource limits |
| YYYY-MM-DD | P2 | 15 min | [Link] | Added retry logic |

---

## ✅ Runbook Testing

**Last Tested:** YYYY-MM-DD
**Tester:** [Name]
**Test Environment:** Staging
**Test Results:** [Pass / Fail / Needs Update]

**Testing Checklist:**
- [ ] Commands execute successfully
- [ ] Links are valid
- [ ] Contact information current
- [ ] Mitigation steps effective
- [ ] Time estimates accurate

---

**Document Version:** 1.0
**Change Log:**
- YYYY-MM-DD: Initial creation
- YYYY-MM-DD: Updated based on incident XXX learnings
