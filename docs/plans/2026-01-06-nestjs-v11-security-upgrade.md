# NestJS v11 Security Upgrade Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Upgrade all 6 NexusGames services from NestJS v10 to v11 to remediate 117 security vulnerabilities (88 HIGH severity).

**Architecture:** Sequential service upgrades with TDD validation. Each service upgraded independently, tested locally, then integration tested. Services with GraphQL require additional @nestjs/graphql and @nestjs/apollo upgrades.

**Tech Stack:** NestJS 11.1.11, Node.js 20+, TypeORM, Prisma (partner-matrix only), GraphQL (3 services), Bull queues (4 services)

---

## Service Vulnerability Summary

| Service | Total | High | GraphQL | Bull | Prisma |
|---------|-------|------|---------|------|--------|
| auth-service | 17 | 12 | No | No | No |
| money-matrix | 18 | 14 | No | Yes | No |
| gammatrix-core | 18 | 13 | Yes | No | No |
| bonus-engine | 25 | 20 | Yes | Yes | No |
| white-label-engine | 16 | 11 | No | Yes | No |
| partner-matrix | 23 | 18 | Yes | Yes | Yes |

---

## Task 1: Verify Node.js Version

**Files:**
- None (environment check)

**Step 1: Check Node.js version**

Run: `node -v`
Expected: v20.x.x or higher

**Step 2: If Node.js < 20, upgrade**

```bash
# Windows: Download from https://nodejs.org/
# Or using nvm-windows:
nvm install 20
nvm use 20
```

**Step 3: Verify npm version**

Run: `npm -v`
Expected: v10.x.x or higher

---

## Task 2: Upgrade auth-service

**Files:**
- Modify: `agents/auth-service/package.json`
- Test: `agents/auth-service/src/modules/kyc/services/kyc.service.spec.ts`

**Step 1: Create backup of current package.json**

```bash
cp agents/auth-service/package.json agents/auth-service/package.json.bak
```

**Step 2: Update NestJS core packages**

```bash
cd agents/auth-service
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 @nestjs/platform-express@^11.1.11 @nestjs/microservices@^11.1.11
```

**Step 3: Update NestJS companion packages**

```bash
npm install @nestjs/config@^4.1.0 @nestjs/jwt@^11.0.0 @nestjs/passport@^11.0.5 @nestjs/schedule@^6.1.0 @nestjs/swagger@^11.2.3 @nestjs/typeorm@^11.0.0 @nestjs/axios@^4.0.0
```

**Step 4: Update dev dependencies**

```bash
npm install -D @nestjs/cli@^11.0.14 @nestjs/schematics@^11.0.5 @nestjs/testing@^11.1.11
```

**Step 5: Run npm audit fix**

```bash
npm audit fix
```

**Step 6: Run tests**

Run: `npm test`
Expected: All tests pass

**Step 7: Build the service**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 8: Verify vulnerabilities fixed**

Run: `npm audit`
Expected: 0 high severity vulnerabilities

**Step 9: Commit changes**

```bash
git add package.json package-lock.json
git commit -m "fix(auth-service): upgrade to NestJS v11 - resolves 12 high vulnerabilities"
```

---

## Task 3: Upgrade money-matrix

**Files:**
- Modify: `agents/money-matrix/package.json`

**Step 1: Create backup**

```bash
cp agents/money-matrix/package.json agents/money-matrix/package.json.bak
```

**Step 2: Update NestJS core packages**

```bash
cd agents/money-matrix
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 @nestjs/platform-express@^11.1.11 @nestjs/microservices@^11.1.11
```

**Step 3: Update NestJS companion packages (includes Bull)**

```bash
npm install @nestjs/config@^4.1.0 @nestjs/jwt@^11.0.0 @nestjs/passport@^11.0.5 @nestjs/schedule@^6.1.0 @nestjs/swagger@^11.2.3 @nestjs/typeorm@^11.0.0 @nestjs/axios@^4.0.0 @nestjs/bull@^11.0.4 @nestjs/event-emitter@^3.0.0
```

**Step 4: Update dev dependencies**

```bash
npm install -D @nestjs/cli@^11.0.14 @nestjs/schematics@^11.0.5 @nestjs/testing@^11.1.11
```

**Step 5: Run npm audit fix**

```bash
npm audit fix
```

**Step 6: Run tests**

Run: `npm test`
Expected: All tests pass

**Step 7: Build the service**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 8: Verify vulnerabilities fixed**

Run: `npm audit`
Expected: 0 high severity vulnerabilities

**Step 9: Commit changes**

```bash
git add package.json package-lock.json
git commit -m "fix(money-matrix): upgrade to NestJS v11 - resolves 14 high vulnerabilities"
```

---

## Task 4: Upgrade gammatrix-core (GraphQL)

**Files:**
- Modify: `agents/gammatrix-core/package.json`

**Step 1: Create backup**

```bash
cp agents/gammatrix-core/package.json agents/gammatrix-core/package.json.bak
```

**Step 2: Update NestJS core packages**

```bash
cd agents/gammatrix-core
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 @nestjs/platform-express@^11.1.11 @nestjs/microservices@^11.1.11
```

**Step 3: Update NestJS companion packages (includes GraphQL)**

```bash
npm install @nestjs/config@^4.1.0 @nestjs/jwt@^11.0.0 @nestjs/passport@^11.0.5 @nestjs/schedule@^6.1.0 @nestjs/swagger@^11.2.3 @nestjs/typeorm@^11.0.0 @nestjs/axios@^4.0.0 @nestjs/graphql@^13.2.3 @nestjs/apollo@^13.2.3
```

**Step 4: Update dev dependencies**

```bash
npm install -D @nestjs/cli@^11.0.14 @nestjs/schematics@^11.0.5 @nestjs/testing@^11.1.11
```

**Step 5: Run npm audit fix**

```bash
npm audit fix
```

**Step 6: Run tests**

Run: `npm test`
Expected: All tests pass

**Step 7: Build the service**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 8: Verify vulnerabilities fixed**

Run: `npm audit`
Expected: 0 high severity vulnerabilities

**Step 9: Commit changes**

```bash
git add package.json package-lock.json
git commit -m "fix(gammatrix-core): upgrade to NestJS v11 - resolves 13 high vulnerabilities"
```

---

## Task 5: Upgrade bonus-engine (GraphQL + Bull)

**Files:**
- Modify: `agents/bonus-engine/package.json`

**Step 1: Create backup**

```bash
cp agents/bonus-engine/package.json agents/bonus-engine/package.json.bak
```

**Step 2: Update NestJS core packages**

```bash
cd agents/bonus-engine
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 @nestjs/platform-express@^11.1.11 @nestjs/microservices@^11.1.11
```

**Step 3: Update NestJS companion packages (GraphQL + Bull + WebSockets)**

```bash
npm install @nestjs/config@^4.1.0 @nestjs/jwt@^11.0.0 @nestjs/passport@^11.0.5 @nestjs/schedule@^6.1.0 @nestjs/swagger@^11.2.3 @nestjs/typeorm@^11.0.0 @nestjs/axios@^4.0.0 @nestjs/graphql@^13.2.3 @nestjs/apollo@^13.2.3 @nestjs/bull@^11.0.4 @nestjs/event-emitter@^3.0.0 @nestjs/cache-manager@^3.0.1 @nestjs/platform-socket.io@^11.1.11 @nestjs/websockets@^11.1.11
```

**Step 4: Update dev dependencies**

```bash
npm install -D @nestjs/cli@^11.0.14 @nestjs/schematics@^11.0.5 @nestjs/testing@^11.1.11
```

**Step 5: Run npm audit fix**

```bash
npm audit fix
```

**Step 6: Run tests**

Run: `npm test`
Expected: All tests pass

**Step 7: Build the service**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 8: Verify vulnerabilities fixed**

Run: `npm audit`
Expected: 0 high severity vulnerabilities

**Step 9: Commit changes**

```bash
git add package.json package-lock.json
git commit -m "fix(bonus-engine): upgrade to NestJS v11 - resolves 20 high vulnerabilities"
```

---

## Task 6: Upgrade white-label-engine (Bull)

**Files:**
- Modify: `agents/white-label-engine/package.json`

**Step 1: Create backup**

```bash
cp agents/white-label-engine/package.json agents/white-label-engine/package.json.bak
```

**Step 2: Update NestJS core packages**

```bash
cd agents/white-label-engine
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 @nestjs/platform-express@^11.1.11 @nestjs/microservices@^11.1.11
```

**Step 3: Update NestJS companion packages (Bull)**

```bash
npm install @nestjs/config@^4.1.0 @nestjs/jwt@^11.0.0 @nestjs/passport@^11.0.5 @nestjs/schedule@^6.1.0 @nestjs/swagger@^11.2.3 @nestjs/typeorm@^11.0.0 @nestjs/axios@^4.0.0 @nestjs/bull@^11.0.4 @nestjs/cache-manager@^3.0.1 @nestjs/throttler@^6.4.0
```

**Step 4: Update dev dependencies**

```bash
npm install -D @nestjs/cli@^11.0.14 @nestjs/schematics@^11.0.5 @nestjs/testing@^11.1.11
```

**Step 5: Run npm audit fix**

```bash
npm audit fix
```

**Step 6: Run tests**

Run: `npm test`
Expected: All tests pass

**Step 7: Build the service**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 8: Verify vulnerabilities fixed**

Run: `npm audit`
Expected: 0 high severity vulnerabilities

**Step 9: Commit changes**

```bash
git add package.json package-lock.json
git commit -m "fix(white-label-engine): upgrade to NestJS v11 - resolves 11 high vulnerabilities"
```

---

## Task 7: Upgrade partner-matrix (GraphQL + Bull + Prisma)

**Files:**
- Modify: `agents/partner-matrix/package.json`

**Step 1: Create backup**

```bash
cp agents/partner-matrix/package.json agents/partner-matrix/package.json.bak
```

**Step 2: Update NestJS core packages**

```bash
cd agents/partner-matrix
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 @nestjs/platform-express@^11.1.11
```

**Step 3: Update NestJS companion packages (GraphQL + Bull + WebSockets)**

```bash
npm install @nestjs/config@^4.1.0 @nestjs/jwt@^11.0.0 @nestjs/passport@^11.0.5 @nestjs/schedule@^6.1.0 @nestjs/swagger@^11.2.3 @nestjs/typeorm@^11.0.0 @nestjs/axios@^4.0.0 @nestjs/graphql@^13.2.3 @nestjs/apollo@^13.2.3 @nestjs/bull@^11.0.4 @nestjs/event-emitter@^3.0.0 @nestjs/platform-socket.io@^11.1.11 @nestjs/websockets@^11.1.11
```

**Step 4: Update dev dependencies**

```bash
npm install -D @nestjs/cli@^11.0.14 @nestjs/schematics@^11.0.5 @nestjs/testing@^11.1.11
```

**Step 5: Regenerate Prisma client**

```bash
npx prisma generate
```

**Step 6: Run npm audit fix**

```bash
npm audit fix
```

**Step 7: Run tests**

Run: `npm test`
Expected: All tests pass

**Step 8: Build the service**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 9: Verify vulnerabilities fixed**

Run: `npm audit`
Expected: 0 high severity vulnerabilities

**Step 10: Commit changes**

```bash
git add package.json package-lock.json
git commit -m "fix(partner-matrix): upgrade to NestJS v11 - resolves 18 high vulnerabilities"
```

---

## Task 8: Cross-Service Integration Validation

**Files:**
- None (validation only)

**Step 1: Run audit on all services**

```bash
for svc in auth-service money-matrix gammatrix-core bonus-engine white-label-engine partner-matrix; do
  echo "=== $svc ==="
  cd agents/$svc && npm audit --audit-level=high && cd ../..
done
```

Expected: All services report 0 high vulnerabilities

**Step 2: Build all services**

```bash
for svc in auth-service money-matrix gammatrix-core bonus-engine white-label-engine partner-matrix; do
  echo "=== Building $svc ==="
  cd agents/$svc && npm run build && cd ../..
done
```

Expected: All builds succeed

**Step 3: Create summary commit**

```bash
git add -A
git commit -m "fix(security): complete NestJS v11 upgrade - resolves 88 high vulnerabilities across 6 services"
```

---

## Task 9: Create Pull Request

**Files:**
- None (git operations)

**Step 1: Push branch to remote**

```bash
git push -u origin fix/security
```

**Step 2: Create PR**

```bash
gh pr create --title "fix(security): NestJS v11 upgrade - 88 high vulnerabilities resolved" --body "## Summary
- Upgraded 6 services from NestJS v10 to v11
- Resolved 117 total vulnerabilities (88 HIGH severity)
- Updated all companion packages (@nestjs/graphql, @nestjs/bull, etc.)

## Services Updated
| Service | Vulnerabilities Fixed |
|---------|----------------------|
| auth-service | 17 (12 high) |
| money-matrix | 18 (14 high) |
| gammatrix-core | 18 (13 high) |
| bonus-engine | 25 (20 high) |
| white-label-engine | 16 (11 high) |
| partner-matrix | 23 (18 high) |

## Test Plan
- [x] npm test passes on all services
- [x] npm run build succeeds on all services
- [x] npm audit shows 0 high vulnerabilities
- [ ] Deploy to staging for integration testing
- [ ] Run E2E tests on staging

---
Generated with Claude Code"
```

---

## Troubleshooting Guide

### Common Issues

**Issue: Peer dependency conflicts**
```bash
# Force resolution
npm install --legacy-peer-deps
```

**Issue: TypeORM compatibility**
```bash
# TypeORM 0.3.x works with @nestjs/typeorm@11
npm install typeorm@^0.3.20
```

**Issue: GraphQL schema errors**
```bash
# Regenerate schema
npm run build
```

**Issue: Bull queue connection errors**
```bash
# Update Bull to v4.16.x for compatibility
npm install bull@^4.16.5
```

**Issue: Tests fail after upgrade**
- Check for deprecated APIs in test files
- Update mock implementations for new NestJS testing module
