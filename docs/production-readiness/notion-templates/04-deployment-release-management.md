# 🚢 Deployment & Release Management

**Owner:** DevOps Team
**Status:** 🔴 Not Started
**Priority:** P0 (Blocker)
**Target Date:** ________
**Last Updated:** 2025-12-28

---

## 📋 Overview

Production deployment strategy, release procedures, and rollback plans for NexusGamesPlatform.

**Goals:**
- Zero-downtime deployments
- Automated rollback on failure
- Full audit trail of all changes
- Progressive rollout with safety checks

---

## 🎯 Deployment Strategy

### Current State (Staging)

**Tools:**
- ArgoCD: GitOps continuous deployment
- Helm: Package management
- Azure Container Registry: Image storage
- GitHub: Source code + CI/CD

**Deployment Flow:**
```
Code Push → GitHub Actions (Build + Test)
  → Docker Image → ACR
  → Update Helm values (Git)
  → ArgoCD detects change
  → ArgoCD syncs to cluster
  → Rolling update
```

---

### Production Deployment Strategy

**Decision:** [ ] Blue/Green [ ] Canary [ ] Rolling Update

#### Option 1: Rolling Update (Default)

**How it works:**
- Create new pods with new version
- Wait for health checks to pass
- Terminate old pods one by one

**Configuration:**
```yaml
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxSurge: 1        # Max new pods during rollout
    maxUnavailable: 0  # Min pods always available (zero downtime)
```

**Pros:**
- Simple, built into Kubernetes
- Zero downtime (with maxUnavailable: 0)
- Gradual rollout

**Cons:**
- Both versions running simultaneously (compatibility required)
- Slower rollout for large deployments

**Recommended for:** Most services

---

#### Option 2: Blue/Green Deployment

**How it works:**
- Deploy new version (green) alongside old (blue)
- Test green version
- Switch traffic from blue to green
- Keep blue as rollback option

**Implementation (using Argo Rollouts):**
```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: money-matrix
spec:
  strategy:
    blueGreen:
      activeService: money-matrix-active
      previewService: money-matrix-preview
      autoPromotionEnabled: false  # Manual approval required
      scaleDownDelaySeconds: 300   # Keep old version 5min for rollback
```

**Pros:**
- Instant rollback (switch traffic back)
- Test new version before full cutover
- Clean separation of versions

**Cons:**
- Requires 2x resources during deployment
- More complex setup

**Recommended for:** Critical services (money-matrix, auth-service)

---

#### Option 3: Canary Deployment

**How it works:**
- Deploy new version to small % of pods
- Monitor metrics (error rate, latency)
- Gradually increase traffic to new version
- Auto-rollback if metrics degrade

**Implementation (using Argo Rollouts + Prometheus):**
```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: gammatrix-core
spec:
  strategy:
    canary:
      steps:
        - setWeight: 10   # 10% traffic to canary
        - pause: {duration: 5m}
        - analysis:
            templates:
              - templateName: error-rate-check
        - setWeight: 25
        - pause: {duration: 5m}
        - setWeight: 50
        - pause: {duration: 5m}
        - setWeight: 100

---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: error-rate-check
spec:
  metrics:
    - name: error-rate
      interval: 1m
      successCondition: result < 0.05  # Less than 5% errors
      failureLimit: 3
      provider:
        prometheus:
          address: http://prometheus:9090
          query: |
            sum(rate(http_requests_total{status=~"5..",app="gammatrix-core"}[5m]))
            /
            sum(rate(http_requests_total{app="gammatrix-core"}[5m]))
```

**Pros:**
- Automated safety checks
- Gradual risk reduction
- Real user traffic testing

**Cons:**
- Complex setup
- Requires good metrics
- Slower deployments

**Recommended for:** High-traffic services with good metrics

---

## 🔧 ArgoCD Configuration

### Production ArgoCD Setup

**Installation:**
```bash
# Install ArgoCD in production cluster
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Expose ArgoCD UI
kubectl patch svc argocd-server -n argocd -p '{"spec": {"type": "LoadBalancer"}}'
```

**Production Project:**
```yaml
# argocd-project.yaml
apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata:
  name: nexusgames-production
  namespace: argocd
spec:
  description: NexusGamesPlatform Production
  sourceRepos:
    - 'https://github.com/yourorg/NexusGamesPlatform'
  destinations:
    - namespace: 'applications'
      server: 'https://kubernetes.default.svc'
  clusterResourceWhitelist:
    - group: '*'
      kind: '*'
  namespaceResourceWhitelist:
    - group: '*'
      kind: '*'
  syncWindows:
    # Only allow syncs during maintenance windows
    - kind: allow
      schedule: '0 2 * * 0-4'  # Sun-Thu 2am UTC
      duration: 4h
      applications:
        - '*'
      manualSync: true
```

---

### Application Definitions

**Example: Money-Matrix Service**

```yaml
# argocd-apps/money-matrix-prod.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: money-matrix-production
  namespace: argocd
spec:
  project: nexusgames-production
  source:
    repoURL: 'https://github.com/yourorg/NexusGamesPlatform'
    targetRevision: main
    path: infrastructure/helm/nexusgames-service
    helm:
      valueFiles:
        - values-production-money-matrix.yaml
      parameters:
        - name: image.tag
          value: 'v1.2.3'  # Managed by CI/CD
  destination:
    server: 'https://kubernetes.default.svc'
    namespace: applications
  syncPolicy:
    automated:
      prune: false      # Don't auto-delete resources
      selfHeal: false   # Don't auto-sync on drift (manual approval)
    syncOptions:
      - CreateNamespace=false
    retry:
      limit: 5
      backoff:
        duration: 5s
        factor: 2
        maxDuration: 3m
  # Pre-sync hook for database migrations
  syncOptions:
    - CreateNamespace=false
  hooks:
    - name: run-migrations
      hookType: PreSync
```

---

### Sync Policies

| Service | Auto-Sync | Auto-Prune | Self-Heal | Reasoning |
|---------|-----------|------------|-----------|-----------|
| auth-service | ❌ No | ❌ No | ❌ No | Critical - manual approval |
| money-matrix | ❌ No | ❌ No | ❌ No | Financial - manual approval |
| gammatrix-core | ❌ No | ❌ No | ❌ No | Core business - manual approval |
| session-service | ✅ Yes | ❌ No | ✅ Yes | Less critical - auto-sync OK |
| content-service | ✅ Yes | ❌ No | ✅ Yes | Non-critical - auto-sync OK |

**Production Policy:** Manual approval for critical services

---

## 📦 Helm Values Management

### Environment-Specific Values

**Structure:**
```
infrastructure/helm/nexusgames-service/
├── Chart.yaml
├── templates/
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── hpa.yaml
│   └── ...
├── values.yaml                            # Default values
├── values-staging.yaml                    # Staging overrides
├── values-production.yaml                 # Production overrides
└── values-production-{service-name}.yaml  # Per-service prod values
```

**Example: values-production-money-matrix.yaml**

```yaml
# Production-specific overrides for money-matrix
replicaCount: 3  # Higher than staging

image:
  repository: nexusgamesstaging.azurecr.io/money-matrix
  tag: v1.2.3  # Specific version (not 'latest')
  pullPolicy: IfNotPresent

resources:
  requests:
    cpu: 1000m
    memory: 1Gi
  limits:
    cpu: 2000m
    memory: 2Gi

autoscaling:
  enabled: true
  minReplicas: 3
  maxReplicas: 8
  targetCPUUtilizationPercentage: 70

env:
  - name: NODE_ENV
    value: production
  - name: LOG_LEVEL
    value: info
  - name: DATABASE_URL
    valueFrom:
      secretKeyRef:
        name: money-matrix-secrets
        key: database-url
  - name: ENCRYPTION_KEY
    valueFrom:
      secretKeyRef:
        name: money-matrix-secrets
        key: encryption-key

livenessProbe:
  httpGet:
    path: /health
    port: 3000
  initialDelaySeconds: 30
  periodSeconds: 10
  timeoutSeconds: 5
  failureThreshold: 3

readinessProbe:
  httpGet:
    path: /ready
    port: 3000
  initialDelaySeconds: 10
  periodSeconds: 5
  timeoutSeconds: 3
  failureThreshold: 3

# Production-specific security
podSecurityContext:
  runAsNonRoot: true
  runAsUser: 1000
  fsGroup: 1000

securityContext:
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false
  capabilities:
    drop:
      - ALL
```

---

## 🗄️ Database Migration Strategy

### Migration Tools

**Decision:** [ ] TypeORM Migrations [ ] Custom Scripts [ ] Other: ______

**Recommended:** TypeORM migrations (already using TypeORM)

---

### Migration Workflow

**Safe Migration Process:**

1. **Write Backward-Compatible Migration**
   ```typescript
   // migrations/1735123456789-AddPaymentProviderStatus.ts
   import { MigrationInterface, QueryRunner } from "typeorm";

   export class AddPaymentProviderStatus1735123456789 implements MigrationInterface {
       public async up(queryRunner: QueryRunner): Promise<void> {
           // Add new column with default
           await queryRunner.query(`
               ALTER TABLE "tenant_payment_providers"
               ADD COLUMN "last_health_check" TIMESTAMP DEFAULT NOW()
           `);

           // Create index
           await queryRunner.query(`
               CREATE INDEX "idx_tenant_providers_health"
               ON "tenant_payment_providers" ("last_health_check")
           `);
       }

       public async down(queryRunner: QueryRunner): Promise<void> {
           await queryRunner.query(`
               DROP INDEX "idx_tenant_providers_health"
           `);
           await queryRunner.query(`
               ALTER TABLE "tenant_payment_providers"
               DROP COLUMN "last_health_check"
           `);
       }
   }
   ```

2. **Test in Staging**
   ```bash
   # In staging
   npm run migration:run
   # Verify data integrity
   # Test application with new schema
   ```

3. **Deploy to Production**
   - Option A: Run migration in pre-sync hook (ArgoCD)
   - Option B: Manual migration before deployment
   - Option C: Init container in deployment

**Recommended:** Manual migration for critical changes

---

### Migration Checklist

**Before Running Migration:**
- [ ] Backup database (automated + manual verification)
- [ ] Test migration on staging with production-sized data
- [ ] Migration is backward-compatible (old code works with new schema)
- [ ] Rollback plan documented
- [ ] Estimated migration time calculated
- [ ] Maintenance window scheduled (if required)

**During Migration:**
- [ ] Run migration in transaction (if possible)
- [ ] Monitor database locks
- [ ] Monitor application errors
- [ ] Keep old version running (don't deploy code yet)

**After Migration:**
- [ ] Verify schema changes applied
- [ ] Verify data integrity
- [ ] Deploy new code
- [ ] Monitor for errors
- [ ] Verify application functionality

---

### ArgoCD Migration Hook

**Pre-Sync Hook (runs before deployment):**

```yaml
# Kubernetes Job for migration
apiVersion: batch/v1
kind: Job
metadata:
  name: money-matrix-migration
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
spec:
  template:
    spec:
      containers:
        - name: migration
          image: nexusgamesstaging.azurecr.io/money-matrix:v1.2.3
          command: ['npm', 'run', 'migration:run']
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef:
                  name: money-matrix-secrets
                  key: database-url
      restartPolicy: Never
  backoffLimit: 3
```

---

## 🔄 Rollback Procedures

### Automated Rollback (ArgoCD)

**Trigger Rollback:**
```bash
# Rollback to previous version
argocd app rollback money-matrix-production

# Rollback to specific revision
argocd app rollback money-matrix-production 123
```

**Kubernetes Rollback:**
```bash
# Check rollout history
kubectl rollout history deployment/money-matrix-nexusgames-service -n applications

# Rollback to previous version
kubectl rollout undo deployment/money-matrix-nexusgames-service -n applications

# Rollback to specific revision
kubectl rollout undo deployment/money-matrix-nexusgames-service -n applications --to-revision=2
```

---

### Manual Rollback Steps

**Emergency Rollback Process (< 5 minutes):**

1. **Identify Issue**
   ```bash
   # Check error rate
   kubectl logs -n applications -l app=money-matrix --tail=100 | grep ERROR

   # Check metrics
   # Prometheus: rate(http_requests_total{status=~"5..",app="money-matrix"}[5m])
   ```

2. **Execute Rollback**
   ```bash
   # Rollback deployment
   kubectl rollout undo deployment/money-matrix-nexusgames-service -n applications

   # Monitor rollback
   kubectl rollout status deployment/money-matrix-nexusgames-service -n applications
   ```

3. **Verify Recovery**
   ```bash
   # Check pod health
   kubectl get pods -n applications -l app=money-matrix

   # Test endpoint
   curl https://api.nexusgames.xyz/money/health

   # Check error rate dropped
   ```

4. **Rollback Database Migration (if needed)**
   ```bash
   # DANGER: Only if migration is reversible
   kubectl run migration-rollback --rm -i --restart=Never \
     --image=nexusgamesstaging.azurecr.io/money-matrix:v1.2.2 \
     -n applications -- npm run migration:revert
   ```

5. **Update ArgoCD**
   ```bash
   # Sync ArgoCD to rolled-back state
   argocd app sync money-matrix-production
   ```

---

## 🚀 Release Process

### Release Checklist

**Pre-Release (1 week before):**
- [ ] Code freeze (no new features)
- [ ] All tests passing (unit, integration, e2e)
- [ ] Security scan passed (no critical vulnerabilities)
- [ ] Load testing completed
- [ ] Database migrations tested in staging
- [ ] Release notes drafted
- [ ] Rollback plan documented

**Release Day (T-0):**
- [ ] Final build from main branch
- [ ] Tag Git commit: `git tag -a v1.2.3 -m "Release v1.2.3"`
- [ ] Push tag: `git push origin v1.2.3`
- [ ] CI/CD builds and pushes Docker image
- [ ] Update Helm values with new image tag
- [ ] Create ArgoCD sync PR
- [ ] Get approval from 2 engineers
- [ ] Merge PR (triggers ArgoCD sync)
- [ ] Monitor deployment in ArgoCD UI
- [ ] Run smoke tests
- [ ] Monitor metrics for 30 minutes
- [ ] Declare release successful or rollback

**Post-Release:**
- [ ] Publish release notes
- [ ] Update documentation
- [ ] Close release tickets
- [ ] Post-mortem (if issues occurred)

---

### Versioning Strategy

**Semantic Versioning:** `MAJOR.MINOR.PATCH`

- **MAJOR:** Breaking changes (v1 → v2)
- **MINOR:** New features (v1.1 → v1.2)
- **PATCH:** Bug fixes (v1.1.1 → v1.1.2)

**Git Tags:**
```bash
# Create release tag
git tag -a v1.2.3 -m "Release v1.2.3: Payment provider multi-tenancy"

# Push tag
git push origin v1.2.3

# CI/CD picks up tag and builds
```

**Docker Image Tags:**
```
nexusgamesstaging.azurecr.io/money-matrix:v1.2.3
nexusgamesstaging.azurecr.io/money-matrix:latest  (points to v1.2.3)
```

---

## 📋 Deployment Runbook

### Standard Deployment

**For Non-Critical Services (content-service, lobby-service):**

```bash
# 1. Update image tag in values file
# infrastructure/helm/nexusgames-service/values-production-content-service.yaml
image:
  tag: v1.2.3

# 2. Commit and push
git add infrastructure/helm/nexusgames-service/values-production-content-service.yaml
git commit -m "chore: update content-service to v1.2.3"
git push origin main

# 3. ArgoCD auto-syncs (if enabled) or manual sync
argocd app sync content-service-production

# 4. Monitor
kubectl get pods -n applications -l app=content-service -w
```

**Expected Time:** 2-5 minutes

---

### Critical Service Deployment

**For Critical Services (money-matrix, auth-service, gammatrix-core):**

```bash
# 1. Schedule maintenance window (if zero-downtime not possible)
# Post to status page: "Scheduled maintenance: Dec 28, 2025 02:00-04:00 UTC"

# 2. Pre-deployment checks
# - All tests green
# - Staging deployment successful
# - Metrics looking healthy

# 3. Backup database
# Azure Portal → Database → Create backup

# 4. Run database migration (if needed)
kubectl apply -f infrastructure/k8s/migrations/money-matrix-migration-job.yaml
kubectl wait --for=condition=complete job/money-matrix-migration -n applications --timeout=300s

# 5. Update image tag
# (Same as standard deployment)

# 6. Create deployment PR
gh pr create --title "Deploy money-matrix v1.2.3 to production" \
  --body "Release notes: https://github.com/yourorg/NexusGamesPlatform/releases/tag/v1.2.3"

# 7. Get approvals (require 2 approvers)
# Wait for approvals in GitHub

# 8. Merge PR
gh pr merge --squash

# 9. Sync ArgoCD
argocd app sync money-matrix-production --prune=false

# 10. Monitor deployment
kubectl rollout status deployment/money-matrix-nexusgames-service -n applications
watch kubectl get pods -n applications -l app=money-matrix

# 11. Run smoke tests
./scripts/smoke-tests.sh production

# 12. Monitor metrics for 30 minutes
# - Error rate < 1%
# - Latency p95 < 500ms
# - No pod restarts
# - Payment success rate > 98%

# 13. Declare success or rollback
echo "✅ Deployment successful" || kubectl rollout undo deployment/money-matrix-nexusgames-service -n applications
```

**Expected Time:** 30-60 minutes (including monitoring)

---

## 🧪 Deployment Validation

### Smoke Tests

**Automated Smoke Test Suite:**

```bash
#!/bin/bash
# scripts/smoke-tests.sh

ENV=${1:-production}
BASE_URL="https://api.nexusgames.xyz"

echo "🧪 Running smoke tests against $ENV..."

# 1. Health checks
echo "1. Testing health endpoints..."
curl -f $BASE_URL/auth/health || exit 1
curl -f $BASE_URL/money/health || exit 1
curl -f $BASE_URL/game/health || exit 1

# 2. Login flow
echo "2. Testing login flow..."
TOKEN=$(curl -s -X POST $BASE_URL/auth/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"smoketest@test.com","password":"TestPassword123"}' | jq -r .access_token)

[[ -z "$TOKEN" ]] && echo "❌ Login failed" && exit 1
echo "✅ Login successful"

# 3. Authenticated request
echo "3. Testing authenticated request..."
curl -f -H "Authorization: Bearer $TOKEN" $BASE_URL/auth/api/v1/auth/me || exit 1

# 4. Payment provider health
echo "4. Testing payment providers..."
curl -f -H "Authorization: Bearer $ADMIN_TOKEN" \
  $BASE_URL/money/api/v1/provider-health/dashboard || exit 1

echo "✅ All smoke tests passed!"
```

---

## 📊 Deployment Metrics

**Track These Metrics:**

| Metric | Target | Alert Threshold |
|--------|--------|-----------------|
| Deployment Frequency | Weekly | - |
| Lead Time (commit to deploy) | < 4 hours | > 24 hours |
| Deployment Success Rate | > 95% | < 90% |
| Mean Time to Recovery (MTTR) | < 30 min | > 1 hour |
| Change Failure Rate | < 15% | > 25% |

---

## ✅ Checklist

**Deployment Readiness:**
- [ ] ArgoCD installed and configured
- [ ] Production project created
- [ ] All services have ArgoCD applications
- [ ] Helm values separated (staging vs production)
- [ ] Database migration strategy defined
- [ ] Rollback procedures tested
- [ ] Smoke test suite created
- [ ] Deployment runbooks documented
- [ ] Team trained on deployment process

---

**Approvals:**

- [ ] DevOps Lead: _________________ Date: _______
- [ ] SRE Lead: _________________ Date: _______
- [ ] Engineering Lead: _________________ Date: _______
