# Bytenode Source Code Protection

**Date:** 2026-02-24
**Status:** Approved
**Goal:** Compile all NestJS service source code to V8 bytecode using Bytenode, preventing reverse-engineering of deployed containers.

## Architecture

```
Source (.ts) → nest build → JS (.js) → bytenode compile → Bytecode (.jsc)
                                                              ↓
              Docker image: main-loader.js + *.jsc + node_modules/ + bytenode runtime
                                                              ↓
              Container: node main-loader.js → bytenode loads main.jsc → app runs
```

- Compilation happens in the Dockerfile builder stage (after `nest build`, before production stage)
- A thin loader script (`main-loader.js`) registers the bytenode require hook and loads `main.jsc`
- Original `.js` and `.js.map` files are deleted from the production image
- `bytenode` is added as a production dependency in each service's `package.json`
- Node.js version must match compile and runtime — both use `node:20-alpine`

## Dockerfile Changes

In the builder stage, after `npm run build`:

```dockerfile
# Install bytenode for compilation
RUN npx bytenode --version

# Compile ALL js files in dist/ to V8 bytecode
RUN find dist -name "*.js" -exec npx bytenode --compile {} \;

# Create loader entry point (registers bytenode require hook)
RUN echo 'require("bytenode");require("./main.jsc");' > dist/main-loader.js

# Remove original JS source files and source maps (keep .jsc and loader only)
RUN find dist -name "*.js" ! -name "main-loader.js" -delete
RUN find dist -name "*.js.map" -delete
RUN find dist -name "*.d.ts" -delete
```

In the production stage, CMD changes to:

```dockerfile
CMD ["node", "dist/main-loader.js"]
```

## Services (17 total)

| Service | Build Type | Phase |
|---------|-----------|-------|
| gammatrix-core | webpack (single bundle) | Phase 1 |
| auth-service | nest build (multi-file) | Phase 1 |
| money-matrix | nest build (multi-file) | Phase 2 |
| partner-matrix | nest build (multi-file) | Phase 2 |
| bonus-engine | nest build (multi-file) | Phase 2 |
| aggregator-integration | nest build (multi-file) | Phase 2 |
| content-service | nest build (multi-file) | Phase 3 |
| free-rounds | nest build (multi-file) | Phase 3 |
| game-catalog | nest build (multi-file) | Phase 3 |
| lobby-service | nest build (multi-file) | Phase 3 |
| provider-integration | nest build (multi-file) | Phase 3 |
| session-service | nest build (multi-file) | Phase 3 |
| notification-gateway | nest build (multi-file) | Phase 3 |
| white-label-engine | nest build (multi-file) | Phase 3 |
| odds-matrix | nest build (multi-file) | Phase 3 |
| compliance-engine | nest build (multi-file) | Phase 3 |
| casino-engine (root) | turbo build | Phase 3 |

## Rollout Plan

### Phase 1 — Pilot (2 services)
- `gammatrix-core` — already webpack-bundled, simplest to compile
- `auth-service` — high-value, standalone

**Validation:** Deploy, verify health checks, game launch, player auth. Confirm no `.js` files in container.

### Phase 2 — High-value services (4 services)
- `money-matrix`, `partner-matrix`, `bonus-engine`, `aggregator-integration`

### Phase 3 — Remaining services (11 services)
- All casino-engine sub-services + notification-gateway, white-label-engine, odds-matrix, compliance-engine

## Validation Checklist (per service)

1. Container starts without errors
2. Health endpoint responds 200
3. No `.js` source files in container (only `.jsc` + `main-loader.js`)
4. Core functionality works (service-specific smoke test)
5. Logs show normal operation

## Rollback Strategy

Revert Dockerfile changes and redeploy previous image tag. Each service deploys independently via tag-based pipeline.

## Constraints

- **Node.js version lock:** Bytecode compiled on Node 20 can only run on Node 20. Major Node upgrades require recompilation.
- **No source-level debugging:** Production containers have no readable source. Error stack traces show bytecode offsets, not line numbers.
- **Build time:** Adds ~30-60s per service for bytecode compilation.
- **bytenode runtime dependency:** ~50KB added to each production image.
