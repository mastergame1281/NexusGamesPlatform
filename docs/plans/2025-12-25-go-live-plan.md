# NexusGames Platform - Go-Live Plan
**Production Launch Playbook**

**Document Version**: 1.0
**Last Updated**: 2025-12-25
**Target Launch Date**: TBD (After 6-8 week readiness period)
**Deployment Strategy**: Blue-Green with Gradual Rollout

---

## Executive Summary

This document provides the operational playbook for launching NexusGames Platform to production. It covers pre-launch preparation, launch day execution, rollback procedures, and post-launch stabilization activities.

**Launch Scope**:
- **3 Frontend Applications**: Admin Portal, Player Portal, Affiliator Portal
- **13 Backend Microservices**: Full platform stack
- **Feature Set**: Core iGaming + Bonus System + Affiliate Tracking
- **Multi-Tenant**: Strict isolation for all tenant data and operations

**Launch Approach**: Blue-green deployment with gradual traffic rollout (0% → 10% → 50% → 100%)

---

## Section 1: Team Assignments & Contact Information

### Launch Team Structure

**Launch Commander** (Decision Authority)
- Name: [TBD]
- Role: Final go/no-go decisions, rollback authorization
- Contact: [Phone/Slack]
- Backup: [TBD]

**Technical Lead**
- Name: [TBD]
- Role: Deployment execution, infrastructure coordination
- Contact: [Phone/Slack]
- Focus: AKS/ArgoCD/Kong/Database operations

**Multi-Tenant Security Lead**
- Name: [TBD]
- Role: Tenant isolation validation, security monitoring
- Contact: [Phone/Slack]
- Focus: Cross-tenant leak detection, auth validation

**Integration Lead**
- Name: [TBD]
- Role: Service-to-service communication, Kafka monitoring
- Contact: [Phone/Slack]
- Focus: Auth propagation, Kafka health, API gateway

**Frontend Lead**
- Name: [TBD]
- Role: Portal functionality, user experience validation
- Contact: [Phone/Slack]
- Focus: Admin/Player/Affiliator portals, UI/UX issues

**Database Lead**
- Name: [TBD]
- Role: Database performance, connection pooling, query monitoring
- Contact: [Phone/Slack]
- Focus: PostgreSQL Flexible Server, connection stability

**On-Call Support** (Hypercare Mode - Week 1)
- Primary: [TBD] - Hours: [TBD]
- Secondary: [TBD] - Hours: [TBD]
- Escalation Path: Launch Commander → CTO

### External Contacts

**Azure Support**: [Support ticket portal, escalation path]
**Game Provider NOC**: [Contact details for top 3 providers]
**Payment Gateway Support**: [24/7 support contacts]
**Kafka/Redis Support**: [Managed service provider contacts]

---

## Section 2: Pre-Launch Checklist

### T-7 Days: Final Validation

**Infrastructure Readiness**
- [ ] All AKS pods healthy in staging environment
- [ ] Blue environment deployed and tested (current production mirror)
- [ ] Green environment deployed with new release
- [ ] ArgoCD sync successful for all 13 microservices
- [ ] Database migrations executed and validated in staging
- [ ] Redis cache warmed with tenant configuration data
- [ ] Kong API Gateway routes configured and tested
- [ ] SSL/TLS certificates valid (>30 days remaining)
- [ ] DNS records configured for production domains
- [ ] Load balancer health checks passing

**Testing Validation** (from 6-8 week readiness period)
- [ ] 200+ tests passing (120 unit, 60 integration, 30 E2E)
- [ ] 30 multi-tenant isolation tests all green
- [ ] Load test results reviewed: P95 < 300ms for APIs
- [ ] Spike test passed: 3x normal load for 5 minutes
- [ ] Soak test passed: 2x normal load for 4 hours
- [ ] Game callback performance: P95 < 50ms
- [ ] Payment webhook performance: P95 < 200ms
- [ ] Cross-tenant leak test: ZERO leaks detected

**Security & Compliance**
- [ ] Penetration test completed, critical/high findings remediated
- [ ] RBAC policies validated in staging
- [ ] JWT token expiry configured (access: 15min, refresh: 7 days)
- [ ] Rate limiting configured: 100 req/min per IP
- [ ] DDoS protection enabled on Azure Front Door
- [ ] GDPR data retention policies configured
- [ ] PCI-DSS payment flow validated (if applicable)
- [ ] Security headers configured (HSTS, CSP, X-Frame-Options)

**Data Preparation**
- [ ] 3-tenant test environment validated:
  - CasinoRoyale: 50 test players, 100 bonus templates
  - LuckyBet: 30 test players, 50 bonus templates
  - MegaSpin: 20 test players, 30 bonus templates
- [ ] Production tenant data loaded (if migrating existing tenants)
- [ ] Database backups verified (automated + manual)
- [ ] Kafka topic partitions configured for expected load
- [ ] Redis eviction policies set (max memory, LRU)

**Monitoring & Alerting**
- [ ] 3 Grafana dashboards live:
  - Multi-Tenant Health Dashboard
  - Integration Stability Dashboard
  - Business Metrics Dashboard
- [ ] P0/P1/P2 alerts configured in Prometheus
- [ ] PagerDuty/OpsGenie integration tested
- [ ] Log aggregation working (Azure Log Analytics)
- [ ] APM tracing enabled (Application Insights)
- [ ] Synthetic monitoring configured (uptime checks every 60s)

**Rollback Preparation**
- [ ] Blue environment (current) ready for instant rollback
- [ ] Automated rollback script tested in staging
- [ ] Manual rollback procedure documented
- [ ] Database rollback scripts prepared (if schema changes)
- [ ] Team trained on rollback decision criteria

**Communication Preparation**
- [ ] Internal launch announcement drafted
- [ ] Customer communication template prepared (if applicable)
- [ ] Status page configured (status.nexusgames.xyz)
- [ ] Post-launch retrospective meeting scheduled (T+3 days)

---

### T-3 Days: Dress Rehearsal

**Full Deployment Simulation in Staging**
- [ ] Execute blue-green deployment in staging environment
- [ ] Simulate gradual traffic rollout (0% → 10% → 50% → 100%)
- [ ] Validate all 15-20 critical user journeys:
  - Admin: Tenant management, bonus creation, player lookup
  - Player: Registration, deposit, game launch, bonus claim, withdrawal
  - Affiliator: Link generation, conversion tracking, commission report
- [ ] Test rollback procedure (green → blue failover)
- [ ] Measure deployment time: Target < 15 minutes
- [ ] Document any issues found, remediate before T-1 day

**Final Team Alignment**
- [ ] Launch day timeline reviewed with full team
- [ ] Contact information verified (phone/Slack)
- [ ] Decision authority clarified (who can call rollback)
- [ ] Communication templates finalized
- [ ] War room setup (physical or Slack channel)

---

### T-1 Day: Final Checks

**Production Environment Freeze**
- [ ] Code freeze in effect (no new deployments except launch)
- [ ] Change advisory board approval obtained (if applicable)
- [ ] All team members confirmed availability for launch window
- [ ] On-call schedule confirmed for hypercare week

**Infrastructure Final Validation**
- [ ] Production AKS cluster health: 100% pods ready
- [ ] Database connection pools configured: auth-service (10), gammatrix-core (20), money-matrix (15)
- [ ] Kafka consumer groups balanced across partitions
- [ ] Redis memory usage < 70% (headroom for launch spike)
- [ ] Horizontal Pod Autoscaler (HPA) enabled: min 2, max 10 replicas
- [ ] Network policies applied (strict egress/ingress)

**Data Final Validation**
- [ ] Production database backup completed < 4 hours ago
- [ ] Backup restoration tested successfully
- [ ] Tenant configuration data verified in production database
- [ ] Game provider integrations tested with staging credentials
- [ ] Payment gateway test transactions successful

**Monitoring Final Validation**
- [ ] All alerts firing correctly in staging
- [ ] Grafana dashboards loading < 2 seconds
- [ ] Log aggregation lag < 30 seconds
- [ ] APM traces showing in Application Insights
- [ ] Runbook links embedded in all P0/P1 alerts

**Communication Final Validation**
- [ ] Status page banner prepared: "Scheduled Maintenance: [Date/Time]"
- [ ] Internal Slack/Teams channel ready (#production-launch)
- [ ] Stakeholder email list confirmed
- [ ] Customer support team briefed on known issues (if any)

---

## Section 3: Launch Day Timeline

**Target Launch Window**: [Specify date/time - recommend Tuesday/Wednesday 10:00 AM local time]

**Timeline Format**: All times in [Timezone - recommend UTC]

---

### T-60 Minutes: Pre-Launch War Room

**10:00 AM - War Room Opens**
- Launch Commander opens Slack channel #production-launch
- All team members join and confirm ready status
- Final go/no-go poll: Each lead reports status
  - Technical Lead: Infrastructure ready
  - Multi-Tenant Security Lead: Security checks passed
  - Integration Lead: Service health confirmed
  - Frontend Lead: Portals ready
  - Database Lead: DB healthy
- **Decision Point**: Launch Commander gives final GO/NO-GO

**10:15 AM - Blue Environment Validation**
- Technical Lead confirms blue environment (current production) healthy
- Database Lead confirms database replication lag < 5 seconds
- Integration Lead confirms Kafka lag < 100 messages across all topics
- All leads report: "Blue environment stable"

**10:30 AM - Green Environment Deployment Begins**
- Technical Lead triggers ArgoCD sync for green environment
- All 13 microservices deploy in parallel
- Expected duration: 10-15 minutes
- Team monitors pod startup health checks

**10:45 AM - Green Environment Validation**
- All pods reach "Ready" state
- Health check endpoints return 200 OK
- Database migrations applied successfully (if any)
- Kafka consumers join consumer groups
- Redis cache initialized
- **Validation Checkpoint**: Green environment fully operational

---

### T-0: Launch Execution

**11:00 AM - Traffic Shift Phase 1: 0% → 10%**
- Technical Lead adjusts Kong API Gateway weighted routing
- Blue: 90%, Green: 10%
- Duration: 15 minutes observation
- Multi-Tenant Security Lead: Monitor for cross-tenant access
- Integration Lead: Monitor service-to-service calls
- Frontend Lead: Monitor user session creation
- Database Lead: Monitor query performance

**11:00-11:15 AM - Validation at 10%**
- **Success Criteria**:
  - [ ] Error rate < 0.5% (P0 alert threshold)
  - [ ] API P95 latency < 300ms
  - [ ] No cross-tenant data leaks detected
  - [ ] No auth failures (excluding user errors)
  - [ ] Database connection pool < 80% utilization
  - [ ] Kafka consumer lag < 500 messages
- **Rollback Trigger**: Any P0 alert fires OR error rate > 1%
- **Decision Point**: Launch Commander gives GO/ROLLBACK

**11:15 AM - Traffic Shift Phase 2: 10% → 50%**
- Technical Lead adjusts routing: Blue 50%, Green 50%
- Duration: 30 minutes observation
- All leads continue monitoring respective areas
- Frontend Lead: Test critical user journeys manually
  - Player registration and login
  - Game launch and play
  - Bonus claim and wagering
  - Deposit and withdrawal

**11:15-11:45 AM - Validation at 50%**
- **Success Criteria**:
  - [ ] Error rate < 0.5%
  - [ ] API P95 latency < 300ms
  - [ ] Game callback success rate > 99%
  - [ ] Payment webhook success rate > 99%
  - [ ] No database deadlocks
  - [ ] Redis hit rate > 85%
- **Rollback Trigger**: Any P0 alert fires OR error rate > 1% for 5+ minutes
- **Decision Point**: Launch Commander gives GO/ROLLBACK

**11:45 AM - Traffic Shift Phase 3: 50% → 100%**
- Technical Lead adjusts routing: Blue 0%, Green 100%
- Duration: 60 minutes observation
- Full production load now on green environment

**11:45 AM-12:45 PM - Validation at 100%**
- **Success Criteria**:
  - [ ] Error rate < 0.5%
  - [ ] API P95 latency < 300ms
  - [ ] All critical user journeys functional
  - [ ] No P0 alerts for 30+ minutes
  - [ ] Database replication lag < 10 seconds
  - [ ] Kafka consumer lag stable or decreasing
  - [ ] HPA scaling appropriately (if load increases)
- **Rollback Trigger**: Any P0 alert fires OR error rate > 1% for 10+ minutes OR multi-tenant leak detected
- **Decision Point**: Launch Commander declares launch SUCCESS or initiates ROLLBACK

**12:45 PM - Launch Declaration**
- **If Success**:
  - Launch Commander announces: "Launch SUCCESSFUL - Green environment stable at 100%"
  - Blue environment remains online but idle (ready for instant rollback if needed)
  - Team transitions to hypercare mode (next 7 days)
  - Status page updated: "All systems operational"
  - Internal announcement sent to company
- **If Rollback**:
  - Follow Section 4: Rollback Procedures

---

### Post-Launch: Hypercare Mode (T+0 to T+7 Days)

**First 4 Hours (Critical Window)**
- All team members remain in war room
- Continuous monitoring of all dashboards
- Incident response: < 5 minute acknowledgment for P0
- No code deployments except critical hotfixes

**First 24 Hours**
- On-call rotation begins (2 engineers, 8-hour shifts)
- Hourly status check-ins in #production-launch
- Monitor business metrics:
  - New player registrations
  - Game launches per hour
  - Bonus claims and conversions
  - Deposit/withdrawal success rates
  - Affiliate conversion tracking
- Database performance review every 6 hours

**First 7 Days (Week 1 Hypercare)**
- Daily standup: 10:00 AM in #production-launch
- Monitor trends for degradation over time
- Review incident log daily
- Document known issues and workarounds
- Customer support feedback review
- Prepare for T+3 retrospective

**T+3 Days: Launch Retrospective**
- What went well
- What went wrong
- What we learned
- Action items for next launch

---

## Section 4: Rollback Procedures

### Rollback Decision Criteria

**Automatic Rollback Triggers** (No manual approval needed)
1. **Critical Security Breach**: Cross-tenant data leak detected
2. **Complete Service Outage**: All 3 portals unreachable for 5+ minutes
3. **Database Corruption**: Data integrity violation detected
4. **Payment Failure**: Payment gateway integration failing (100% error rate for 5+ minutes)

**Manual Rollback Triggers** (Launch Commander decision)
1. **P0 Alert Storm**: 3+ P0 alerts within 10 minutes
2. **High Error Rate**: > 2% error rate sustained for 10+ minutes
3. **Severe Performance Degradation**: API P95 > 1000ms for 10+ minutes
4. **Multi-Tenant Isolation Failure**: Any evidence of cross-tenant access
5. **Integration Cascade Failure**: 3+ microservices reporting unhealthy

---

### Rollback Execution: Instant Traffic Shift (Green → Blue)

**Step 1: Declare Rollback** (< 30 seconds)
- Launch Commander announces in #production-launch: "ROLLBACK INITIATED - Reason: [brief]"
- Technical Lead acknowledges rollback command

**Step 2: Traffic Shift** (< 2 minutes)
- Technical Lead adjusts Kong API Gateway routing: Green 0%, Blue 100%
- All traffic immediately returns to blue environment (previous production)
- Green environment remains running for diagnostics

**Step 3: Validation** (2-5 minutes)
- Verify traffic flowing to blue environment
- Check error rate returns to baseline (< 0.1%)
- Confirm all critical user journeys functional
- Launch Commander announces: "ROLLBACK COMPLETE - Traffic on blue environment"

**Step 4: Post-Rollback** (Next 2 hours)
- Technical Lead captures green environment logs and metrics
- Team conducts root cause analysis in war room
- Database Lead checks for any data inconsistencies
- Multi-Tenant Security Lead reviews security logs
- Status page updated: "Investigating service disruption - Resolved"
- Customer communication sent (if outage was user-facing)

**Step 5: Recovery Plan** (Next 24-48 hours)
- Team identifies root cause of rollback
- Fix implemented and tested in staging
- Decision on re-launch timing (same day vs. next week)
- Retrospective scheduled

---

### Rollback Execution: Database Schema Rollback (If Needed)

**Only if green environment applied database migrations**

**Step 1: Assess Migration Impact** (< 10 minutes)
- Database Lead reviews applied migrations
- Determine if backward-compatible or breaking
- If backward-compatible: No action needed (blue can run on new schema)
- If breaking: Proceed to rollback migration

**Step 2: Execute Migration Rollback** (< 15 minutes)
- Database Lead runs migration rollback script in production
- Example: `npm run migration:revert` for each breaking migration
- Verify schema matches blue environment expectations
- Test database connections from blue environment

**Step 3: Validation** (5 minutes)
- Confirm blue environment healthy with rolled-back schema
- Run smoke tests from blue environment
- Check for data loss (should be none if migrations designed properly)

**Step 4: Post-Rollback Data Audit** (Next 24 hours)
- Database Lead audits for any data inconsistencies
- Check multi-tenant isolation (no cross-tenant data mixing)
- Verify referential integrity
- Document any data cleanup needed

---

## Section 5: Communication Templates

### Template 1: Internal Launch Announcement (Success)

**Subject**: NexusGames Platform - Production Launch SUCCESSFUL

**Body**:
```
Team,

I'm pleased to announce that the NexusGames Platform has successfully launched to production as of [Date/Time].

Launch Summary:
- All 3 portals live: Admin, Player, Affiliator
- 13 microservices deployed and healthy
- Multi-tenant architecture operational with strict isolation
- Zero critical issues during launch

Current Status:
- Error rate: [X]% (well below 0.5% threshold)
- API latency: P95 [X]ms (target: <300ms)
- All critical user journeys validated

Next Steps:
- Hypercare mode active for next 7 days
- On-call team monitoring 24/7
- Daily standup at 10:00 AM in #production-launch
- Retrospective scheduled for [T+3 date]

Thank you to the entire team for your hard work during the 6-8 week readiness period.

[Launch Commander Name]
```

---

### Template 2: Internal Rollback Announcement

**Subject**: NexusGames Platform - Rollback Executed

**Body**:
```
Team,

We have executed a rollback of the NexusGames Platform production launch at [Time].

Rollback Reason: [Brief description]

Current Status:
- Traffic returned to previous production environment (blue)
- All services operational and stable
- No data loss
- User impact: [Describe if any]

Next Steps:
- Root cause analysis underway
- War room active for next 2 hours in #production-launch
- Fix development begins immediately
- Re-launch timing TBD (likely [estimated date])

Customer Impact:
[None / Minimal / Describe]

Updates will be provided every 30 minutes until resolved.

[Launch Commander Name]
```

---

### Template 3: Customer Communication (If Applicable)

**Subject**: [Platform Name] - Scheduled Maintenance Complete

**Body**:
```
Dear [Customer/Player],

We have successfully completed scheduled maintenance on [Date] to enhance our platform with new features and improved performance.

What's New:
- Enhanced admin portal with improved tenant management
- Faster game loading times
- Upgraded bonus system with more flexible promotions
- Improved affiliate tracking and reporting

You may now access the platform as usual. If you experience any issues, please contact our support team at [support email/phone].

Thank you for your patience.

[Platform Name] Team
```

---

### Template 4: Status Page Update (During Launch)

**Banner Message**:
```
Scheduled Maintenance: [Date] [Time] - [Duration estimate]
We are deploying platform enhancements. Some services may be temporarily unavailable.
```

**Post-Launch Update**:
```
All systems operational. Platform enhancements successfully deployed.
```

---

## Section 6: Post-Launch Monitoring Checklist

### First 4 Hours: Intensive Monitoring

**Every 15 Minutes - Check Dashboards**:
- [ ] Multi-Tenant Health Dashboard
  - Tenant isolation score: 100% (no leaks)
  - Active tenants: [expected count]
  - Cross-tenant query attempts: 0
- [ ] Integration Stability Dashboard
  - Auth success rate: > 99%
  - Kafka consumer lag: < 500 messages
  - Service-to-service call success: > 99.5%
  - Circuit breaker state: All CLOSED
- [ ] Business Metrics Dashboard
  - Active users: [trending as expected]
  - Game sessions per minute: [baseline]
  - Bonus claims per hour: [baseline]
  - Transaction success rate: > 99%

**Every 30 Minutes - Manual Validation**:
- [ ] Admin Portal: Login, view tenant list, create test bonus
- [ ] Player Portal: Login, launch game, claim bonus
- [ ] Affiliator Portal: Login, view conversions, generate link

**Every 60 Minutes - Infrastructure Check**:
- [ ] AKS pod health: All running (kubectl get pods -n applications)
- [ ] Database connection pools: < 80% utilized
- [ ] Redis memory usage: < 80%
- [ ] Kafka disk usage: < 70%
- [ ] HPA scaling events: Review and validate appropriate

---

### First 24 Hours: Trend Monitoring

**Every 4 Hours - Review Trends**:
- [ ] Error rate trend: Should remain stable or decrease
- [ ] Latency trend: Should remain stable (no gradual increase)
- [ ] Memory usage trend: Should stabilize after initial warmup
- [ ] CPU usage trend: Should follow expected traffic pattern
- [ ] Database query performance: No slow query count increase
- [ ] Failed authentication trend: Should match historical baseline

**Every 8 Hours - Business Metrics**:
- [ ] New player registrations vs. historical average
- [ ] Game session duration vs. baseline
- [ ] Bonus conversion rate vs. baseline
- [ ] Deposit/withdrawal volume vs. forecast
- [ ] Affiliate conversion rate vs. baseline

**Daily - Incident Review**:
- [ ] Review all P1/P2 incidents from past 24 hours
- [ ] Identify patterns or recurring issues
- [ ] Assign ownership for incident follow-ups
- [ ] Update known issues list

---

### First 7 Days: Stability Validation

**Daily Standup Agenda**:
1. Overnight incidents and resolution
2. Current system health (past 24 hours)
3. Business metrics trends
4. Customer support feedback themes
5. Upcoming risks (e.g., weekend traffic spike)
6. Action items from previous day

**Weekly Metrics to Track**:
- [ ] Total incidents: P0 / P1 / P2 / P3 counts
- [ ] Mean time to detect (MTTD) for incidents
- [ ] Mean time to resolve (MTTR) for incidents
- [ ] Customer support ticket volume vs. pre-launch
- [ ] Multi-tenant isolation test results (run weekly)
- [ ] Performance regression tests (run weekly)
- [ ] Load test results (run weekly at low-traffic time)

---

## Section 7: Known Issues & Workarounds

**Documented During Launch**:
- Issue #1: [Title]
  - Impact: [User-facing / Internal only]
  - Severity: [P0/P1/P2/P3]
  - Workaround: [Steps]
  - Fix ETA: [Date]
- Issue #2: [Title]
  - ...

**Pre-Launch Known Issues** (from 6-8 week readiness period):
- [List any known issues with accepted risk]
- [Include workarounds and planned fix dates]

---

## Section 8: Decision Trees

### Decision Tree 1: Error Rate Spike

```
Error rate > 1% for 5+ minutes
    ├─ Check: Is it isolated to one service?
    │   ├─ YES → Restart affected service pods
    │   │         └─ Error rate drops? YES → Monitor closely
    │   │                               NO → Isolate service (remove from load balancer)
    │   └─ NO → Error across multiple services
    │             └─ Check: Database connection issue?
    │                 ├─ YES → Increase connection pool size + restart affected pods
    │                 └─ NO → Check Kafka lag
    │                     ├─ Kafka lag > 10,000 → Scale Kafka consumers + clear DLQ
    │                     └─ Other → Escalate to Launch Commander for ROLLBACK decision
```

### Decision Tree 2: Performance Degradation

```
API P95 latency > 500ms
    ├─ Check: Database query performance
    │   ├─ Slow queries detected → Enable query caching + consider rollback
    │   └─ Database healthy → Check downstream services
    ├─ Check: External API (game providers, payment gateways)
    │   ├─ Timeout rate high → Enable circuit breaker + use fallback
    │   └─ External APIs healthy → Check HPA scaling
    ├─ Check: HPA not scaling?
    │   ├─ Manually scale pods to max
    │   └─ If latency persists → ROLLBACK
```

### Decision Tree 3: Multi-Tenant Isolation Breach

```
Cross-tenant data access detected
    ├─ IMMEDIATE ROLLBACK (no validation needed)
    ├─ Capture all logs from affected services
    ├─ Isolate affected tenant data
    ├─ Notify security team
    ├─ Conduct full audit of tenant data access
    └─ Do NOT re-launch until penetration test re-validation
```

---

## Section 9: Success Criteria Summary

**Launch is considered successful when**:
1. All 3 portals accessible and functional for 4+ hours
2. Error rate < 0.5% sustained
3. API P95 latency < 300ms sustained
4. Zero multi-tenant isolation breaches
5. Zero P0 alerts for 2+ hours
6. All critical user journeys validated manually
7. Business metrics trending as expected
8. Customer support tickets < 5 (excluding user errors)

**Hypercare period (Week 1) is successful when**:
1. Zero unplanned rollbacks
2. P0 incident count: 0
3. P1 incident count: < 3
4. MTTR for all incidents: < 2 hours
5. Multi-tenant isolation: 100% (weekly test)
6. Performance: P95 latency consistently < 300ms
7. Business metrics: Within ±20% of forecast

---

## Appendix A: Runbook Links

**Incident Response Runbooks**:
- P0: Multi-Tenant Isolation Breach → [Link to runbook]
- P0: Complete Service Outage → [Link to runbook]
- P0: Database Corruption → [Link to runbook]
- P1: High Error Rate → [Link to runbook]
- P1: Performance Degradation → [Link to runbook]
- P1: Kafka Consumer Lag → [Link to runbook]
- P1: Database Connection Pool Exhaustion → [Link to runbook]
- P2: Single Service Degradation → [Link to runbook]

**Operational Runbooks**:
- Manual Service Restart → [Link to runbook]
- Scale Pods Manually → [Link to runbook]
- Clear Kafka DLQ → [Link to runbook]
- Database Connection Pool Tuning → [Link to runbook]
- Redis Cache Flush → [Link to runbook]

---

## Appendix B: Grafana Dashboard URLs

- Multi-Tenant Health Dashboard: [URL]
- Integration Stability Dashboard: [URL]
- Business Metrics Dashboard: [URL]
- Infrastructure Health Dashboard: [URL]
- Database Performance Dashboard: [URL]
- Kafka Monitoring Dashboard: [URL]

---

## Appendix C: Command Reference

**AKS Operations**:
```bash
# Check pod health
kubectl get pods -n applications

# Describe failing pod
kubectl describe pod <pod-name> -n applications

# View pod logs
kubectl logs <pod-name> -n applications --tail=100

# Restart deployment
kubectl rollout restart deployment/<service-name> -n applications

# Scale deployment manually
kubectl scale deployment/<service-name> --replicas=5 -n applications
```

**ArgoCD Operations**:
```bash
# Check app sync status
argocd app get nexusgames-platform

# Sync app manually
argocd app sync nexusgames-platform

# Rollback to previous version
argocd app rollback nexusgames-platform
```

**Database Operations**:
```bash
# Check active connections
SELECT count(*) FROM pg_stat_activity WHERE datname = 'nexusgames';

# Check slow queries
SELECT query, mean_exec_time FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;

# Check replication lag
SELECT EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp())) AS replication_lag_seconds;
```

**Kong Operations**:
```bash
# Adjust blue-green weights (10% green)
curl -X PATCH http://kong-admin:8001/upstreams/nexusgames-green/targets/<target-id> \
  --data "weight=10"

# Adjust blue-green weights (100% green)
curl -X PATCH http://kong-admin:8001/upstreams/nexusgames-green/targets/<target-id> \
  --data "weight=100"
```

---

## Document Control

**Version History**:
- v1.0 - 2025-12-25 - Initial go-live plan created

**Review Schedule**:
- Pre-launch: T-7 days, T-3 days, T-1 day
- Post-launch: T+1 week (update with actual launch data)

**Approval**:
- Technical Lead: [Name] - [Date]
- Launch Commander: [Name] - [Date]
- CTO: [Name] - [Date]

---

**END OF GO-LIVE PLAN**
