# Docker Production Hardening Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Harden all 19 Dockerfiles across NexusGamesPlatform for production security — non-root users, multi-stage builds, dumb-init signal handling, .dockerignore files, and Kubernetes security contexts.

**Architecture:** Standardize on a proven production pattern (money-matrix as reference): multi-stage build with Alpine, non-root user (UID 1001), dumb-init for PID 1, NODE_ENV=production, health checks. Services needing Prisma get OpenSSL support. Casino-engine sub-services share a common pattern with shared/common package resolution. K8s deployments get securityContext with readOnlyRootFilesystem, runAsNonRoot, and capability drops.

**Tech Stack:** Docker multi-stage builds, node:20-alpine, dumb-init, Kubernetes securityContext

**Branch:** `feat/docker-production-hardening`

---

## Service Inventory & Grouping

### Group A — Needs Full Hardening (single-stage, root, dev Dockerfiles)
| # | Service | Path | Issues |
|---|---------|------|--------|
| 1 | partner-matrix | `agents/partner-matrix/Dockerfile` | Single-stage, root, build tools in final image, Prisma |
| 2 | gammatrix-core | `agents/gammatrix-core/Dockerfile` | Single-stage, root, build tools in final image |
| 3 | casino-engine (root) | `agents/casino-engine/Dockerfile` | Single-stage, root, copies entire tree |
| 4 | bonus-engine | `agents/bonus-engine/Dockerfile` | Single-stage, root (uses node user but no multi-stage) |
| 5 | white-label-engine | `agents/white-label-engine/Dockerfile` | Single-stage, dev deps installed |

### Group B — Needs User & Signal Hardening (multi-stage but root)
| # | Service | Path | Issues |
|---|---------|------|--------|
| 6 | content-service | `agents/casino-engine/services/content-service/Dockerfile` | Root, no user, no dumb-init |
| 7 | free-rounds | `agents/casino-engine/services/free-rounds/Dockerfile` | Root, no user, no dumb-init |
| 8 | lobby-service | `agents/casino-engine/services/lobby-service/Dockerfile` | Root, no user, no dumb-init |
| 9 | provider-integration | `agents/casino-engine/services/provider-integration/Dockerfile` | Root, no user, no dumb-init |
| 10 | session-service | `agents/casino-engine/services/session-service/Dockerfile` | Root, no user, no dumb-init |
| 11 | game-catalog | `agents/casino-engine/services/game-catalog/Dockerfile` | Root, no user, no dumb-init |

### Group C — Needs Minor Hardening (already partially secured)
| # | Service | Path | Issues |
|---|---------|------|--------|
| 12 | aggregator-integration | `agents/casino-engine/services/aggregator-integration/Dockerfile` | Missing dumb-init, node_modules chown |
| 13 | auth-service | `agents/auth-service/Dockerfile` | Missing dumb-init, npm cache |
| 14 | notification-gateway | `agents/notification-gateway/Dockerfile` | Missing dumb-init, npm cache |
| 15 | compliance-engine | `agents/compliance-engine/Dockerfile` | Missing dumb-init |
| 16 | odds-matrix | `agents/odds-matrix/Dockerfile` | Missing dumb-init |
| 17 | money-matrix | `agents/money-matrix/Dockerfile` | Reference (best). Only missing npm cache clean |

### Group D — Non-Node Services (separate patterns)
| # | Service | Path | Notes |
|---|---------|------|-------|
| 18 | data-hub-go | `agents/data-hub-go/Dockerfile` | Go binary, already well-hardened |
| 19 | analytics-platform | `agents/analytics-platform/Dockerfile` | Python, already well-hardened |

---

## Reference Pattern (money-matrix — best current Dockerfile)

```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder
WORKDIR /workspace/agents/{service-name}
RUN apk add --no-cache python3 make g++
COPY agents/{service-name}/package.json ./
COPY agents/{service-name}/package-lock.json* ./
RUN npm ci --legacy-peer-deps || npm install --no-package-lock
RUN npm rebuild bcrypt --build-from-source
COPY shared /workspace/shared
COPY libs /workspace/libs
COPY agents/{service-name}/src ./src
COPY agents/{service-name}/*.json ./
RUN npm run build
RUN npm prune --production --legacy-peer-deps || npm prune --omit=dev --legacy-peer-deps || true

# Stage 2: Production
FROM node:20-alpine AS production
WORKDIR /app
RUN apk add --no-cache curl dumb-init
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/{service-name}/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/{service-name}/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/{service-name}/package.json ./
ENV NODE_ENV=production
EXPOSE {port}
USER nodejs
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:{port}/health || exit 1
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main"]
```

---

## Task 1: Create standard .dockerignore for all services

**Files:**
- Create: `agents/partner-matrix/.dockerignore`
- Create: `agents/gammatrix-core/.dockerignore`
- Create: `agents/casino-engine/.dockerignore` (covers all sub-services)
- Create: `agents/money-matrix/.dockerignore`
- Create: `agents/compliance-engine/.dockerignore`
- Create: `agents/odds-matrix/.dockerignore`
- Create: `agents/notification-gateway/.dockerignore`
- Create: `agents/white-label-engine/.dockerignore`
- Create: `agents/data-hub-go/.dockerignore`
- Create: `agents/analytics-platform/.dockerignore`

**Step 1: Create .dockerignore for each service missing one**

Use the root `.dockerignore` as template. Each service-level .dockerignore should contain:

```
node_modules
dist
npm-debug.log
.env
.env.*
!.env.example
.git
.gitignore
README.md
*.md
test/
tests/
coverage/
.vscode
.idea
.DS_Store
Thumbs.db
*.log
*.tmp
docker-compose*.yml
.dockerignore
Dockerfile
```

For `data-hub-go`, use Go-specific ignore:
```
*.exe
*.test
*.out
vendor/
.git
.gitignore
README.md
```

For `analytics-platform`, use Python-specific ignore:
```
__pycache__
*.pyc
.venv
venv/
.git
.gitignore
README.md
tests/
.env
.env.*
```

**Step 2: Commit**

```bash
git add agents/*/.dockerignore
git commit -m "chore(docker): add .dockerignore files to all services"
```

---

## Task 2: Harden partner-matrix Dockerfile (Group A — Prisma service)

**Files:**
- Modify: `agents/partner-matrix/Dockerfile`

**Step 1: Rewrite as multi-stage production Dockerfile**

```dockerfile
# Stage 1: Build
FROM node:20-alpine3.19 AS builder

WORKDIR /workspace/agents/partner-matrix

# Install build dependencies and OpenSSL for Prisma
RUN apk add --no-cache python3 make g++ openssl-dev

# Copy package files
COPY agents/partner-matrix/package.json ./
COPY agents/partner-matrix/package-lock.json* ./

# Install all dependencies (including devDependencies for build)
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /workspace/shared

# Copy application source and Prisma schema
COPY agents/partner-matrix/src ./src
COPY agents/partner-matrix/*.json ./
COPY agents/partner-matrix/prisma ./prisma

# Generate Prisma Client
RUN npx prisma generate

# Build application
RUN npm run build

# Remove devDependencies
RUN npm prune --production --legacy-peer-deps || npm prune --omit=dev --legacy-peer-deps || true

# Stage 2: Production
FROM node:20-alpine3.19 AS production

WORKDIR /app

# Install runtime dependencies only
RUN apk add --no-cache curl dumb-init openssl

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/package.json ./
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/partner-matrix/prisma ./prisma

# Set environment
ENV NODE_ENV=production
ENV PORT=8006

EXPOSE 8006

# Switch to non-root user
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8006/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["node", "dist/main"]
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/Dockerfile
git commit -m "feat(partner-matrix): harden Dockerfile for production"
```

---

## Task 3: Harden gammatrix-core Dockerfile (Group A — core service)

**Files:**
- Modify: `agents/gammatrix-core/Dockerfile`

**Step 1: Rewrite as multi-stage production Dockerfile**

```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /workspace/agents/gammatrix-core

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY agents/gammatrix-core/package.json ./
COPY agents/gammatrix-core/package-lock.json* ./

# Install all dependencies
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /workspace/shared

# Copy application source
COPY agents/gammatrix-core/src ./src
COPY agents/gammatrix-core/*.json ./

# Build application
RUN npm run build

# Remove devDependencies
RUN npm prune --production --legacy-peer-deps || npm prune --omit=dev --legacy-peer-deps || true

# Stage 2: Production
FROM node:20-alpine AS production

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache curl dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/gammatrix-core/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/gammatrix-core/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /workspace/agents/gammatrix-core/package.json ./

# Set environment
ENV NODE_ENV=production
ENV PORT=8001

EXPOSE 8001

USER nodejs

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8001/api/v1/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main"]
```

**Step 2: Commit**

```bash
git add agents/gammatrix-core/Dockerfile
git commit -m "feat(gammatrix-core): harden Dockerfile for production"
```

---

## Task 4: Harden casino-engine root Dockerfile (Group A)

**Files:**
- Modify: `agents/casino-engine/Dockerfile`

**Step 1: Rewrite as multi-stage production Dockerfile**

Read the current Dockerfile first to understand structure, then apply the standard pattern. This is the casino-engine monorepo root — it needs to copy shared/common and build from casino-engine root context.

Follow the same pattern as money-matrix but adapted for casino-engine's monorepo structure with turbo/shared packages.

**Step 2: Commit**

```bash
git add agents/casino-engine/Dockerfile
git commit -m "feat(casino-engine): harden root Dockerfile for production"
```

---

## Task 5: Harden bonus-engine Dockerfile (Group A)

**Files:**
- Modify: `agents/bonus-engine/Dockerfile`

**Step 1: Rewrite as multi-stage production Dockerfile**

Read current Dockerfile first. Apply standard pattern: multi-stage build, non-root user (nodejs:1001), dumb-init, NODE_ENV=production, health check with curl.

**Step 2: Commit**

```bash
git add agents/bonus-engine/Dockerfile
git commit -m "feat(bonus-engine): harden Dockerfile for production"
```

---

## Task 6: Harden white-label-engine Dockerfile (Group A)

**Files:**
- Modify: `agents/white-label-engine/Dockerfile`

**Step 1: Rewrite as multi-stage production Dockerfile**

Read current Dockerfile first. Apply standard pattern. This service has Prisma — needs OpenSSL in both build and runtime stages (like partner-matrix pattern).

**Step 2: Commit**

```bash
git add agents/white-label-engine/Dockerfile
git commit -m "feat(white-label-engine): harden Dockerfile for production"
```

---

## Task 7: Harden casino-engine sub-services (Group B — 6 services)

**Files:**
- Modify: `agents/casino-engine/services/content-service/Dockerfile`
- Modify: `agents/casino-engine/services/free-rounds/Dockerfile`
- Modify: `agents/casino-engine/services/lobby-service/Dockerfile`
- Modify: `agents/casino-engine/services/provider-integration/Dockerfile`
- Modify: `agents/casino-engine/services/session-service/Dockerfile`
- Modify: `agents/casino-engine/services/game-catalog/Dockerfile`

**Step 1: Read each Dockerfile to understand its build context and port**

Each sub-service builds from `agents/casino-engine/` as context. They share `shared/common` package. Apply the aggregator-integration pattern (best casino-engine sub-service reference) with these additions:
- Add `dumb-init` in production stage
- Add non-root user `nodejs:1001`
- Add `ENTRYPOINT ["dumb-init", "--"]`
- Add `USER nodejs`
- Add `ENV NODE_ENV=production`
- Add `--chown=nodejs:nodejs` to COPY commands
- Keep their existing port and health check path

Ports (verify from each Dockerfile):
- content-service: 3002
- free-rounds: 3006
- lobby-service: 3003
- provider-integration: 3004
- session-service: 3001
- game-catalog: 3005 (verify)

**Step 2: Apply hardening to each Dockerfile**

For each sub-service, the production stage should look like:

```dockerfile
# Production stage
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy built application (with chown)
COPY --from=builder --chown=nodejs:nodejs /app/services/{service}/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/services/{service}/package.json ./

# Copy shared common if needed
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/dist ./node_modules/@casino-engine/common/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/common/package.json ./node_modules/@casino-engine/common/

ENV NODE_ENV=production
EXPOSE {port}

USER nodejs

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:{port}/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main"]
```

**Step 3: Commit all 6 together**

```bash
git add agents/casino-engine/services/*/Dockerfile
git commit -m "feat(casino-engine): harden all sub-service Dockerfiles for production"
```

---

## Task 8: Harden partially-secured services (Group C — 5 services)

**Files:**
- Modify: `agents/casino-engine/services/aggregator-integration/Dockerfile`
- Modify: `agents/auth-service/Dockerfile`
- Modify: `agents/notification-gateway/Dockerfile`
- Modify: `agents/compliance-engine/Dockerfile`
- Modify: `agents/odds-matrix/Dockerfile`

**Step 1: Read each Dockerfile and add missing hardening**

Each service already has non-root user and multi-stage build. Add:

1. **dumb-init** to all 5:
   - Add `RUN apk add --no-cache dumb-init` (or append to existing apk add)
   - Add `ENTRYPOINT ["dumb-init", "--"]` before CMD

2. **npm cache clean** where missing (aggregator-integration, auth-service, notification-gateway):
   - Not critical — node_modules are copied from builder, no npm cache in prod stage

3. **NODE_ENV=production** where missing

4. **--chown in COPY** where missing (aggregator-integration has partial chown)

**Step 2: Commit**

```bash
git add agents/casino-engine/services/aggregator-integration/Dockerfile \
      agents/auth-service/Dockerfile \
      agents/notification-gateway/Dockerfile \
      agents/compliance-engine/Dockerfile \
      agents/odds-matrix/Dockerfile
git commit -m "feat(docker): add dumb-init and complete hardening for partially-secured services"
```

---

## Task 9: Add dumb-init to money-matrix (reference service polish)

**Files:**
- Modify: `agents/money-matrix/Dockerfile`

**Step 1: Money-matrix already has dumb-init. Only add npm cache cleanup.**

Add after npm prune in builder stage:
```dockerfile
RUN npm cache clean --force
```

**Step 2: Commit**

```bash
git add agents/money-matrix/Dockerfile
git commit -m "chore(money-matrix): add npm cache cleanup to Dockerfile"
```

---

## Task 10: Minor hardening for non-Node services (Group D)

**Files:**
- Modify: `agents/data-hub-go/Dockerfile` (minor)
- Modify: `agents/analytics-platform/Dockerfile` (minor)

**Step 1: data-hub-go — already well-hardened. Only add:**
- `ENTRYPOINT` if missing (check for signal handling)
- Verify USER directive uses numeric UID

**Step 2: analytics-platform — already well-hardened. Only add:**
- `dumb-init` equivalent for Python (tini or direct exec)
- Verify USER directive

These services are already in good shape. Only make changes if there are clear gaps.

**Step 3: Commit if any changes made**

```bash
git add agents/data-hub-go/Dockerfile agents/analytics-platform/Dockerfile
git commit -m "chore(docker): minor hardening for non-Node services"
```

---

## Task 11: Create Kubernetes securityContext template

**Files:**
- Create: `infrastructure/k8s/security-context-patch.yaml`

**Step 1: Create a reference securityContext patch**

This is a documentation/template file that shows the recommended securityContext for all deployments. The actual deployment manifests are managed by ArgoCD/Helm — this serves as a reference for applying via `kubectl patch` or Helm values.

```yaml
# Reference security context for all NexusGamesPlatform deployments
# Apply via: kubectl patch deployment <name> -n applications --patch-file security-context-patch.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: DEPLOYMENT_NAME
  namespace: applications
spec:
  template:
    spec:
      securityContext:
        runAsNonRoot: true
        runAsUser: 1001
        runAsGroup: 1001
        fsGroup: 1001
      containers:
        - name: nexusgames-service
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop:
                - ALL
          volumeMounts:
            - name: tmp-dir
              mountPath: /tmp
      volumes:
        - name: tmp-dir
          emptyDir:
            sizeLimit: 100Mi
```

**Step 2: Create a script to apply security contexts to all deployments**

```bash
# infrastructure/k8s/apply-security-contexts.sh
#!/bin/bash
# Apply production security contexts to all NexusGamesPlatform deployments
# Usage: ./apply-security-contexts.sh

NAMESPACE="applications"
DEPLOYMENTS=(
  "partner-matrix-nexusgames-service"
  "gammatrix-core-nexusgames-service"
  "money-matrix-nexusgames-service"
  "auth-nexusgames-service"
  "notification-gateway-nexusgames-service"
  "white-label-engine-nexusgames-service"
  "bonus-engine-nexusgames-service"
  "compliance-engine-nexusgames-service"
  "odds-matrix-nexusgames-service"
  "analytics-platform-nexusgames-service"
)

for DEPLOY in "${DEPLOYMENTS[@]}"; do
  echo "Patching $DEPLOY..."
  kubectl patch deployment "$DEPLOY" -n "$NAMESPACE" --type=strategic -p '{
    "spec": {
      "template": {
        "spec": {
          "securityContext": {
            "runAsNonRoot": true,
            "runAsUser": 1001,
            "runAsGroup": 1001,
            "fsGroup": 1001
          },
          "containers": [{
            "name": "nexusgames-service",
            "securityContext": {
              "allowPrivilegeEscalation": false,
              "capabilities": {
                "drop": ["ALL"]
              }
            }
          }]
        }
      }
    }
  }'
done

echo "Done. Verify with: kubectl get pods -n $NAMESPACE"
```

**Step 3: Commit**

```bash
git add infrastructure/k8s/
git commit -m "feat(infra): add Kubernetes security context templates and apply script"
```

---

## Task 12: Verification and testing

**Step 1: Build each hardened Dockerfile locally to verify no build errors**

```bash
# Test Group A services
docker build -f agents/partner-matrix/Dockerfile -t partner-matrix:hardened .
docker build -f agents/gammatrix-core/Dockerfile -t gammatrix-core:hardened .
docker build -f agents/bonus-engine/Dockerfile -t bonus-engine:hardened .
docker build -f agents/white-label-engine/Dockerfile -t white-label-engine:hardened .

# Test casino-engine sub-services (build from agents/casino-engine/ context)
cd agents/casino-engine
docker build -f services/lobby-service/Dockerfile -t lobby-service:hardened .
docker build -f services/content-service/Dockerfile -t content-service:hardened .
docker build -f services/free-rounds/Dockerfile -t free-rounds:hardened .
docker build -f services/provider-integration/Dockerfile -t provider-integration:hardened .
docker build -f services/session-service/Dockerfile -t session-service:hardened .
docker build -f services/game-catalog/Dockerfile -t game-catalog:hardened .
docker build -f services/aggregator-integration/Dockerfile -t aggregator-integration:hardened .
cd ../..

# Test other services
docker build -f agents/auth-service/Dockerfile -t auth-service:hardened .
docker build -f agents/notification-gateway/Dockerfile -t notification-gateway:hardened .
docker build -f agents/money-matrix/Dockerfile -t money-matrix:hardened .
docker build -f agents/compliance-engine/Dockerfile -t compliance-engine:hardened .
docker build -f agents/odds-matrix/Dockerfile -t odds-matrix:hardened .
```

**Step 2: Verify containers start and respond to health checks**

```bash
# Quick smoke test for each
docker run --rm -d --name test-pm partner-matrix:hardened
docker exec test-pm id  # Should show uid=1001(nodejs)
docker stop test-pm
```

**Step 3: Verify no source code accessible in production images**

```bash
# Should NOT find .ts files in production image
docker run --rm partner-matrix:hardened find /app -name "*.ts" 2>/dev/null | head -5
# Should only find dist/ and node_modules/
docker run --rm partner-matrix:hardened ls -la /app/
```

**Step 4: Final commit with all verification notes**

```bash
git add -A
git commit -m "chore(docker): finalize production hardening across all services"
```

---

## Execution Order & Dependencies

```
Task 1  (.dockerignore)          — independent, do first
Task 2  (partner-matrix)         — independent
Task 3  (gammatrix-core)         — independent
Task 4  (casino-engine root)     — independent
Task 5  (bonus-engine)           — independent
Task 6  (white-label-engine)     — independent
Task 7  (casino sub-services)    — independent (6 files)
Task 8  (Group C hardening)      — independent (5 files)
Task 9  (money-matrix polish)    — independent
Task 10 (non-Node services)      — independent
Task 11 (K8s security contexts)  — independent
Task 12 (verification)           — depends on ALL above
```

Tasks 1-11 are fully independent and can be parallelized across team members.
Task 12 must run after all others complete.

---

## Rollback Plan

If a hardened Dockerfile breaks a service in production:
1. Revert the specific Dockerfile to its previous version: `git checkout HEAD~1 -- agents/{service}/Dockerfile`
2. Rebuild and redeploy via pipeline tag
3. K8s security contexts can be removed: `kubectl patch deployment <name> -n applications --type=json -p '[{"op":"remove","path":"/spec/template/spec/securityContext"}]'`

## Success Criteria

- All 17 Node.js services run as non-root (UID 1001)
- All services use multi-stage builds (no build tools in production image)
- All services use dumb-init for proper signal handling
- No `.ts` source files present in production images
- All services have .dockerignore files
- K8s securityContext template available for deployment hardening
- All Dockerfiles build successfully
