# Bytenode Source Code Protection — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Compile all NestJS services to V8 bytecode using Bytenode so production Docker images contain no readable JavaScript source.

**Architecture:** Each Dockerfile's builder stage compiles `dist/*.js` to `.jsc` bytecode after `nest build`. A thin `main-loader.js` registers bytenode's require hook and loads the compiled entry point. Original `.js`/`.map`/`.d.ts` files are deleted. Production images ship only bytecode.

**Tech Stack:** bytenode (V8 bytecode compiler), Node.js 20 (alpine), existing NestJS + Docker multi-stage builds

**Important Notes:**
- Two dist patterns exist: **flat** (`dist/main.js`) and **nested** (`dist/agents/{service}/src/main.js`)
- `bytenode` must be a **production dependency** (needed at runtime to load `.jsc` files)
- Node.js major version must match between compile and runtime (both node:20-alpine)

---

## Phase 1: Pilot Services

### Task 1: Add bytenode to gammatrix-core

**Files:**
- Modify: `agents/gammatrix-core/package.json`
- Modify: `agents/gammatrix-core/Dockerfile`

**Step 1: Add bytenode as production dependency**

In `agents/gammatrix-core/package.json`, add to `dependencies`:
```json
"bytenode": "^1.5.7"
```

**Step 2: Add bytecode compilation to Dockerfile builder stage**

In `agents/gammatrix-core/Dockerfile`, after `RUN npm run build` (line 24), add:

```dockerfile
# Compile JS to V8 bytecode
RUN npx bytenode --compile dist/main.js
RUN echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

**Step 3: Update CMD in production stage**

Change line 58 from:
```dockerfile
CMD ["node", "dist/main"]
```
to:
```dockerfile
CMD ["node", "dist/main-loader.js"]
```

**Step 4: Test locally**

```bash
cd G:/nativeHub/NexusGamesPlatform
docker build -f agents/gammatrix-core/Dockerfile -t gammatrix-core:bytenode-test .
docker run --rm gammatrix-core:bytenode-test ls -la dist/
# Expected: main-loader.js, main.jsc — NO main.js
docker run --rm -e PORT=8001 -e DB_HOST=localhost gammatrix-core:bytenode-test node -e "console.log('bytenode check'); require('bytenode'); console.log('OK')"
# Expected: "bytenode check" then "OK"
```

**Step 5: Commit**

```bash
git add agents/gammatrix-core/package.json agents/gammatrix-core/Dockerfile
git commit -m "feat(gammatrix-core): add bytenode V8 bytecode compilation"
```

---

### Task 2: Add bytenode to auth-service

**Files:**
- Modify: `agents/auth-service/package.json`
- Modify: `agents/auth-service/Dockerfile`

**Important:** auth-service has a **nested dist path**: `dist/agents/auth-service/src/main.js`. The loader must reference the correct nested path.

**Step 1: Add bytenode as production dependency**

In `agents/auth-service/package.json`, add to `dependencies`:
```json
"bytenode": "^1.5.7"
```

**Step 2: Add bytecode compilation to Dockerfile builder stage**

In `agents/auth-service/Dockerfile`, after `RUN npm run build` (line 22), add:

```dockerfile
# Compile ALL JS files in dist/ to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \;
# Create loader that registers bytenode require hook, then loads compiled entry
RUN echo 'require("bytenode");require("./agents/auth-service/src/main.jsc");' > dist/main-loader.js
# Remove original JS source files, source maps, and declarations
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

**Step 3: Update CMD in production stage**

Change line 56 from:
```dockerfile
CMD ["node", "dist/agents/auth-service/src/main"]
```
to:
```dockerfile
CMD ["node", "dist/main-loader.js"]
```

**Step 4: Test locally**

```bash
docker build -f agents/auth-service/Dockerfile -t auth-service:bytenode-test .
docker run --rm auth-service:bytenode-test find dist -name "*.js" -o -name "*.jsc" | head -20
# Expected: .jsc files and main-loader.js only — NO other .js files
```

**Step 5: Commit**

```bash
git add agents/auth-service/package.json agents/auth-service/Dockerfile
git commit -m "feat(auth-service): add bytenode V8 bytecode compilation"
```

---

### Task 3: Deploy Phase 1 pilot and validate

**Step 1: Bump versions**

- `agents/gammatrix-core/package.json` → bump version
- `agents/auth-service/package.json` → bump version

**Step 2: Tag and push to trigger pipeline**

```bash
git tag gammatrix-core-v{new_version}
git tag auth-service-v{new_version}
git push origin feat/docker-production-hardening --tags
```

**Step 3: Validate after deployment**

For each service, verify:
```bash
# 1. Pod is running
kubectl get pods -n applications | grep {service}

# 2. Health endpoint responds
kubectl exec deployment/{service}-nexusgames-service -n applications -- curl -s http://localhost:{port}/health

# 3. No JS source in container
kubectl exec deployment/{service}-nexusgames-service -n applications -- find dist -name "*.js" ! -name "main-loader.js"
# Expected: no output (no JS files except loader)

# 4. JSC files exist
kubectl exec deployment/{service}-nexusgames-service -n applications -- find dist -name "*.jsc" | head -5
# Expected: .jsc files listed
```

**Step 4: Smoke test functionality**
- gammatrix-core: Test game launch, player endpoints
- auth-service: Test login, token validation

---

## Phase 2: High-Value Services

### Task 4: Add bytenode to money-matrix

**Files:**
- Modify: `agents/money-matrix/package.json`
- Modify: `agents/money-matrix/Dockerfile`

**Important:** money-matrix has **nested dist path**: `dist/agents/money-matrix/src/main.js`

**Step 1: Add bytenode dependency**

Add `"bytenode": "^1.5.7"` to `dependencies` in `agents/money-matrix/package.json`.

**Step 2: Add compilation to Dockerfile**

After `RUN npm run build` (line 29), add:

```dockerfile
# Compile ALL JS files to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \;
RUN echo 'require("bytenode");require("./agents/money-matrix/src/main.jsc");' > dist/main-loader.js
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

**Step 3: Update CMD**

Change line 70 from `CMD ["node", "dist/agents/money-matrix/src/main"]` to:
```dockerfile
CMD ["node", "dist/main-loader.js"]
```

**Step 4: Commit**

```bash
git add agents/money-matrix/package.json agents/money-matrix/Dockerfile
git commit -m "feat(money-matrix): add bytenode V8 bytecode compilation"
```

---

### Task 5: Add bytenode to partner-matrix

**Files:**
- Modify: `agents/partner-matrix/package.json`
- Modify: `agents/partner-matrix/Dockerfile`

**Note:** partner-matrix has **flat dist**: `dist/main.js`

**Step 1: Add bytenode dependency**

Add `"bytenode": "^1.5.7"` to `dependencies` in `agents/partner-matrix/package.json`.

**Step 2: Add compilation to Dockerfile**

After `RUN npm run build` (line 28), add:

```dockerfile
# Compile ALL JS files to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \;
RUN echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

**Step 3: Update CMD**

Change line 68 from `CMD ["node", "dist/main"]` to:
```dockerfile
CMD ["node", "dist/main-loader.js"]
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/package.json agents/partner-matrix/Dockerfile
git commit -m "feat(partner-matrix): add bytenode V8 bytecode compilation"
```

---

### Task 6: Add bytenode to bonus-engine

**Files:**
- Modify: `agents/bonus-engine/package.json`
- Modify: `agents/bonus-engine/Dockerfile`

**Note:** bonus-engine has **flat dist**: `dist/main.js`

**Step 1: Add bytenode dependency**

Add `"bytenode": "^1.5.7"` to `dependencies` in `agents/bonus-engine/package.json`.

**Step 2: Add compilation to Dockerfile**

After `RUN npm run build` (line 29), add:

```dockerfile
RUN find dist -name "*.js" -exec npx bytenode --compile {} \;
RUN echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

**Step 3: Update CMD**

Change line 68 from `CMD ["node", "dist/main"]` to:
```dockerfile
CMD ["node", "dist/main-loader.js"]
```

**Step 4: Commit**

```bash
git add agents/bonus-engine/package.json agents/bonus-engine/Dockerfile
git commit -m "feat(bonus-engine): add bytenode V8 bytecode compilation"
```

---

### Task 7: Add bytenode to aggregator-integration

**Files:**
- Modify: `agents/casino-engine/services/aggregator-integration/package.json`
- Modify: `agents/casino-engine/services/aggregator-integration/Dockerfile`

**Note:** aggregator-integration has **flat dist**: `dist/main.js`. Also has shared common lib at `/shared/common/dist/` which should also be compiled.

**Step 1: Add bytenode dependency**

Add `"bytenode": "^1.5.7"` to `dependencies` in `agents/casino-engine/services/aggregator-integration/package.json`.

**Step 2: Add compilation to Dockerfile**

After `RUN npm run build` (line 32), add:

```dockerfile
RUN find dist -name "*.js" -exec npx bytenode --compile {} \;
RUN echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

**Step 3: Update CMD**

Change line 76 from `CMD ["node", "dist/main"]` to:
```dockerfile
CMD ["node", "dist/main-loader.js"]
```

**Step 4: Commit**

```bash
git add agents/casino-engine/services/aggregator-integration/package.json agents/casino-engine/services/aggregator-integration/Dockerfile
git commit -m "feat(aggregator-integration): add bytenode V8 bytecode compilation"
```

---

### Task 8: Deploy Phase 2 and validate

Same validation as Task 3 for: money-matrix, partner-matrix, bonus-engine, aggregator-integration.

**Deploy in batches:**
- Batch A: partner-matrix + bonus-engine (flat dist, lower risk)
- Batch B: money-matrix + aggregator-integration

---

## Phase 3: Remaining Services

### Task 9: Add bytenode to casino-engine sub-services

Apply the same pattern to all 6 remaining casino-engine sub-services. All have **flat dist** (`dist/main.js`).

**Services:**
- `agents/casino-engine/services/content-service/`
- `agents/casino-engine/services/free-rounds/`
- `agents/casino-engine/services/game-catalog/`
- `agents/casino-engine/services/lobby-service/`
- `agents/casino-engine/services/provider-integration/`
- `agents/casino-engine/services/session-service/`

For each: add bytenode dep, add compile step after build, update CMD, commit.

---

### Task 10: Add bytenode to remaining standalone services

**Services (all flat dist):**
- `agents/notification-gateway/` — CMD: `node dist/main.js`
- `agents/white-label-engine/` — CMD: `node dist/main`
- `agents/odds-matrix/` — CMD: `node dist/main`
- `agents/compliance-engine/` — CMD: `node dist/main`

For each: add bytenode dep, add compile step after build, update CMD, commit.

---

### Task 11: Deploy Phase 3 and final validation

Deploy all remaining services in batches. Run full platform smoke test:
1. Game launch works
2. Deposits/withdrawals work
3. Partner commissions calculate
4. Admin panels load
5. All health endpoints green
6. No `.js` source files in any production container
