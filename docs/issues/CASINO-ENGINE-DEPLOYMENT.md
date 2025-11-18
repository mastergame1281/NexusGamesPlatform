# Casino Engine Deployment Issue

## Issue Summary
Casino-engine agent fails to start in Kubernetes with CrashLoopBackOff status due to TypeScript compilation errors in the Turbo monorepo workspace dependencies.

## Issue Type
Bug

## Priority
High

## Status
Open

## Environment
- Platform: Local Kubernetes (Minikube)
- Node Version: 20-alpine
- Build Tool: Turbo (monorepo)
- Framework: NestJS
- Deployment: Kubernetes 1.28+

## Description

The casino-engine agent, which is structured as a Turbo monorepo with multiple NestJS services, fails to start due to TypeScript compilation errors during the `npm run dev` command. The agent enters a CrashLoopBackOff loop in Kubernetes.

### Current Deployment Status
- **gammatrix-core**: ✅ Running
- **money-matrix**: ✅ Running
- **partner-matrix**: ✅ Running
- **data-hub**: ✅ Running
- **casino-engine**: ❌ CrashLoopBackOff

## Root Cause Analysis

### Primary Issue
TypeScript compilation fails in the `@casino-engine/common` workspace package with the following errors:

```
@casino-engine/common:build: src/redis-client.ts(1,19): error TS2307: Cannot find module 'ioredis' or its corresponding type declarations.
@casino-engine/common:build: src/redis-client.ts(71,32): error TS2345: Argument of type 'unknown' is not assignable to parameter of type 'string'.
```

### Contributing Factors

1. **Monorepo Workspace Resolution**
   - The `@casino-engine/common` package is located in `agents/casino-engine/shared/common/`
   - Dependencies are not properly resolved during Docker build
   - Turbo build process cannot find ioredis types

2. **Build Process Flow**
   ```
   Docker Build → npm ci (root) → Copy shared → Copy app → npm run build
                                                              ↓
                                                      Turbo runs builds
                                                              ↓
                                                      Fails on @casino-engine/common
   ```

3. **TypeScript Configuration**
   - Strict mode enabled in `shared/common/tsconfig.json`
   - Module resolution issues in monorepo context
   - Type definitions not accessible to workspace packages

## Steps to Reproduce

1. Build Docker image:
   ```bash
   eval $(minikube -p minikube docker-env)
   docker build -f agents/casino-engine/Dockerfile -t nexusgames/casino-engine:local .
   ```

2. Deploy to Kubernetes:
   ```bash
   kubectl apply -f infrastructure/local/agents/casino-engine.yaml
   ```

3. Observe pod status:
   ```bash
   kubectl get pods -n applications
   # casino-engine pod shows CrashLoopBackOff
   ```

4. Check logs:
   ```bash
   kubectl logs -n applications <casino-engine-pod-name>
   ```

## Attempted Solutions

### ✅ Completed
1. **Added @nestjs/cli dependency** - Required for NestJS workspace builds
2. **Disabled noImplicitAny** - Reduced TypeScript strictness in common package
3. **Updated Dockerfile** - Added conditional npm install for shared/common
4. **Fixed start command** - Changed from `start:dev` to `dev`

### ❌ Unsuccessful
- Installing ioredis in shared/common package.json
- Installing dependencies in shared/common during Docker build
- TypeScript configuration adjustments

## Proposed Solutions

### Option 1: Fix Workspace Dependencies (Recommended)
**Effort**: Medium | **Risk**: Low

Update the monorepo structure to properly resolve workspace dependencies:

1. Add ioredis to root package.json workspace dependencies
2. Configure Turbo to hoist dependencies
3. Update tsconfig paths for proper module resolution

```json
// agents/casino-engine/package.json
{
  "workspaces": [
    "services/*",
    "shared/*"
  ],
  "dependencies": {
    "ioredis": "^5.3.2"  // Hoist to root
  }
}
```

### Option 2: Install Dependencies Per Workspace
**Effort**: Low | **Risk**: Medium

Modify Dockerfile to install dependencies in each workspace:

```dockerfile
# Install shared library dependencies
RUN if [ -d "./shared/common" ]; then \
      cd ./shared/common && \
      npm install && \
      npm run build; \
    fi
```

### Option 3: Simplify Monorepo Structure
**Effort**: High | **Risk**: Medium

Flatten the monorepo or move shared code to npm packages:
- Extract @casino-engine/common to separate npm package
- Publish to private registry or use file: protocol
- Remove workspace complexity

### Option 4: Skip Build Step in Container
**Effort**: Low | **Risk**: High

Run TypeScript compilation in watch mode only (development workaround):

```dockerfile
# Skip build, rely on dev mode compilation
RUN echo "Skipping build - will compile in dev mode"
CMD ["npm", "run", "dev"]
```

## Impact

### Current Impact
- Casino-engine services unavailable in local Kubernetes
- Unable to test casino game integration
- 80% deployment completion (4/5 agents)

### Potential Impact if Not Fixed
- Cannot deploy casino-engine to staging/production
- Game catalog and session management unavailable
- Provider integrations non-functional

## Acceptance Criteria

- [ ] casino-engine pod status shows `Running` (1/1)
- [ ] All 9 workspace packages build successfully
- [ ] No TypeScript compilation errors in logs
- [ ] NestJS services start without crashes
- [ ] Health check endpoint responds (when implemented)
- [ ] All casino-engine services accessible via API gateway

## Technical Details

### File Locations
- Dockerfile: `agents/casino-engine/Dockerfile`
- Package.json: `agents/casino-engine/package.json`
- Common package: `agents/casino-engine/shared/common/`
- TypeScript config: `agents/casino-engine/shared/common/tsconfig.json`
- Kubernetes manifest: `infrastructure/local/agents/casino-engine.yaml`

### Dependencies
```json
{
  "@nestjs/cli": "^10.2.1",
  "turbo": "^1.11.2",
  "typescript": "^5.3.3",
  "ioredis": "^5.3.2"
}
```

### Workspace Structure
```
agents/casino-engine/
├── package.json (root)
├── services/
│   ├── api-gateway/
│   ├── content-service/
│   ├── free-rounds/
│   ├── game-catalog/
│   ├── lobby-service/
│   ├── provider-integration/
│   └── session-service/
└── shared/
    ├── common/ (← compilation fails here)
    └── types/
```

## Related Issues
- Health checks not implemented (to be added after deployment works)
- Redis client configuration needs environment variables
- API gateway routing configuration pending

## Labels
`deployment`, `kubernetes`, `docker`, `typescript`, `monorepo`, `turbo`, `nestjs`, `bug`

## Assignee
TBD

## Reporter
Claude Code (AI Assistant)

## Created
2025-11-16

## Updated
2025-11-16

## Comments

### Comment 1 - Investigation Findings
The issue is rooted in how Turbo monorepos handle workspace dependencies during Docker builds. The `npm ci` command installs dependencies from the lock file, but workspace-internal dependencies (like @casino-engine/common) are not properly linked when copied into the container.

The ioredis package IS installed in the common package's package.json, but TypeScript cannot resolve it because:
1. Node modules are installed at the root level by npm ci
2. Shared folder is copied after root install
3. Workspace symlinks are not preserved in Docker COPY
4. TypeScript looks for types relative to the workspace package location

### Comment 2 - Recommended Next Steps
1. Test Option 1 (hoist dependencies to root)
2. If that fails, try Option 2 (install per workspace)
3. Document the working solution
4. Apply same pattern to other workspace packages
5. Add integration tests to prevent regression

### Comment 3 - Workaround for Development
For local development testing, you can:
1. Build without the casino-engine
2. Deploy other 4 agents (all working)
3. Develop casino-engine locally with `npm run dev`
4. Test via port-forward once containerization is fixed

## Attachments
- Build logs: See `kubectl logs -n applications <pod-name>`
- Dockerfile: `agents/casino-engine/Dockerfile`
- Error screenshots: TBD

---

**This issue is blocking 100% deployment completion. Priority should be high to unblock full local development environment setup.**
