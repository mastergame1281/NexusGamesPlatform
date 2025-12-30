# Intermittent Authentication Issue Analysis - White Label Engine

## Executive Summary

**Issue**: Intermittent "No authorization token provided" errors despite Authorization header being sent
**Service**: white-label-engine
**Pattern**: Non-deterministic failures (sometimes works, sometimes fails)
**Severity**: HIGH - Affects user authentication reliability

---

## Root Cause Hypotheses (Ranked by Likelihood)

### 1. RACE CONDITION: Header Parsing Timing Issue ⭐⭐⭐⭐⭐ (MOST LIKELY)

**Evidence Found**:
```typescript
// jwt-auth.guard.ts:107-108
private extractTokenFromHeader(request: Request): string | undefined {
  const [type, token] = request.headers.authorization?.split(' ') ?? [];
  return type === 'Bearer' ? token : undefined;
}
```

**Problem**: Direct access to `request.headers.authorization` with optional chaining

**Why This Causes Intermittent Failures**:

1. **Express.js Header Parsing**: Headers are normalized to lowercase by Express.js, but the parsing happens DURING the request lifecycle
2. **Timing Window**: The middleware chain executes:
   ```
   TenantResolverMiddleware (line 31) → APP_GUARD guards (line 84-100)
   ```
3. **Race Condition Scenario**:
   - Request arrives with `Authorization: Bearer <token>`
   - TenantResolverMiddleware executes async operations (DB queries)
   - While waiting, Express continues parsing headers
   - JwtAuthGuard fires before header normalization completes
   - `request.headers.authorization` returns `undefined`
   - Next request: timing aligns, works fine

**Code Path**:
```
app.module.ts:104-108 → TenantResolverMiddleware.use() [ASYNC]
                     ↓
app.module.ts:84-86  → JwtAuthGuard.canActivate()
                     ↓
jwt-auth.guard.ts:52 → extractTokenFromHeader()
                     ↓
jwt-auth.guard.ts:107 → request.headers.authorization [MAY BE UNDEFINED]
```

### 2. CASE-SENSITIVITY ISSUE ⭐⭐⭐⭐

**Evidence**:
```typescript
// Line 107: Uses lowercase 'authorization'
const [type, token] = request.headers.authorization?.split(' ') ?? [];

// But HTTP headers can arrive as:
// - "Authorization" (standard)
// - "authorization" (normalized)
// - "AUTHORIZATION" (rare but possible)
```

**Why This Causes Intermittent Failures**:

1. **Express Normalization**: Express converts headers to lowercase, but timing matters
2. **Proxy/Kong Interference**: If Kong or reverse proxy modifies headers, case may vary
3. **HTTP/2 vs HTTP/1.1**: Different protocols handle header case differently

**Proof**: No explicit case-insensitive header access in the code

### 3. MIDDLEWARE EXECUTION ORDER ISSUE ⭐⭐⭐⭐

**Evidence**:
```typescript
// app.module.ts:104-108
configure(consumer: MiddlewareConsumer) {
  consumer
    .apply(TenantResolverMiddleware)  // Executes FIRST
    .forRoutes('*');
}

// app.module.ts:84-100
providers: [
  { provide: APP_GUARD, useClass: JwtAuthGuard },        // Guard 1
  { provide: APP_GUARD, useClass: RolesGuard },          // Guard 2
  { provide: APP_GUARD, useClass: PermissionsGuard },    // Guard 3
  { provide: APP_GUARD, useClass: TenantValidationGuard }, // Guard 4
]
```

**Problem**: TenantResolverMiddleware performs 4 async database queries before guards execute

**Async Operations in TenantResolverMiddleware**:
1. Line 42: `await this.domainService.findByDomain(hostname)`
2. Line 44: `await this.tenantService.findOne(customDomain.tenantId)`
3. Line 59: `await this.tenantService.findBySubdomain(subdomain)`
4. Line 73: `await this.tenantService.findOne(tenantId)`

**Why This Causes Intermittent Failures**:
- Each DB query has variable latency (10-500ms)
- Request object might be modified during async operations
- Headers may not be fully parsed when guards execute

### 4. CIRCUIT BREAKER STATE AFFECTING AUTH ⭐⭐⭐

**Evidence**:
```typescript
// auth-service.client.ts:79-96
const introspectionResult = await this.circuitBreaker.execute(
  'auth-service-validate-token',
  async () => {
    const result = await firstValueFrom(
      this.httpService.post(
        `${this.config.baseUrl}/api/v1/internal/tokens/introspect`,
        { token },
        {
          headers: { 'X-Internal-Api-Key': this.config.apiKey },
          timeout: this.config.timeout, // 5000ms default
        },
      ),
    );
    return result.data;
  },
);
```

**Circuit Breaker Configuration**:
```typescript
// circuit-breaker.service.ts:31-37
private readonly defaultOptions: Required<CircuitBreakerOptions> = {
  failureThreshold: 5,
  successThreshold: 3,
  timeout: 30000, // 30 seconds
  volumeThreshold: 10,
  failureRateThreshold: 50,
};
```

**Why This Causes Intermittent Failures**:
- Circuit opens after 5 failures or 50% failure rate
- When OPEN, rejects requests immediately WITHOUT checking token
- When HALF_OPEN, any failure reopens circuit
- Token extraction happens BEFORE circuit breaker check
- Error "No authorization token provided" could be masking circuit breaker errors

### 5. KONG HEADER FORWARDING INCONSISTENCY ⭐⭐

**Evidence**:
```typescript
// jwt-auth.guard.ts:62-72
const kongValidated = request.headers['x-consumer-custom-id'];

if (kongValidated && this.isValidKongRequest(request)) {
  // Kong has validated and request is from trusted source
  request.user = this.extractUserFromKongHeaders(request);
  return true;
} else if (kongValidated) {
  // Kong header present but request not from trusted source
  this.logger.warn(`Untrusted Kong header from IP: ${request.ip}`);
  // Fall through to normal JWT validation
}
```

**Why This Causes Intermittent Failures**:
- Kong might intermittently strip/modify headers
- IP validation in `isValidKongRequest` might fail (line 125-162)
- If Kong validation fails, falls back to JWT validation
- Original Authorization header might be missing at this point

---

## Code Areas to Investigate First (Priority Order)

### Priority 1: Token Extraction Logic
**File**: `G:/nexdev/NexusGamesPlatform/agents/white-label-engine/src/common/guards/jwt-auth.guard.ts`
**Lines**: 106-109

**Investigation Steps**:
1. Add detailed logging BEFORE header access:
   ```typescript
   private extractTokenFromHeader(request: Request): string | undefined {
     // Log ALL headers
     this.logger.debug(`All headers: ${JSON.stringify(request.headers)}`);
     this.logger.debug(`Authorization header exists: ${!!request.headers.authorization}`);
     this.logger.debug(`Authorization value: ${request.headers.authorization}`);

     const [type, token] = request.headers.authorization?.split(' ') ?? [];
     this.logger.debug(`Extracted type: ${type}, token length: ${token?.length}`);
     return type === 'Bearer' ? token : undefined;
   }
   ```

2. Check for case-sensitivity:
   ```typescript
   // Check both cases
   const authHeader = request.headers.authorization ||
                      request.headers.Authorization ||
                      request.headers['authorization'] ||
                      request.headers['Authorization'];
   ```

### Priority 2: Middleware Execution Timing
**File**: `G:/nexdev/NexusGamesPlatform/agents/white-label-engine/src/middleware/tenant-resolver.middleware.ts`
**Lines**: 31-108

**Investigation Steps**:
1. Add timing logs:
   ```typescript
   async use(req: Request, res: Response, next: NextFunction) {
     const startTime = Date.now();
     this.logger.debug(`[TenantResolver START] Path: ${req.path}, Headers present: ${!!req.headers.authorization}`);

     // ... existing code ...

     const duration = Date.now() - startTime;
     this.logger.debug(`[TenantResolver END] Duration: ${duration}ms, Headers still present: ${!!req.headers.authorization}`);
     next();
   }
   ```

2. Check if headers are modified:
   ```typescript
   const headersBefore = { ...req.headers };
   // ... async operations ...
   const headersAfter = { ...req.headers };
   if (JSON.stringify(headersBefore) !== JSON.stringify(headersAfter)) {
     this.logger.warn('Headers modified during middleware execution!');
   }
   ```

### Priority 3: Guard Execution Order
**File**: `G:/nexdev/NexusGamesPlatform/agents/white-label-engine/src/app.module.ts`
**Lines**: 84-100

**Investigation Steps**:
1. Add execution order logging to each guard:
   ```typescript
   // In JwtAuthGuard.canActivate()
   this.logger.debug('[GUARD 1] JwtAuthGuard executing');

   // In RolesGuard.canActivate()
   this.logger.debug('[GUARD 2] RolesGuard executing');

   // etc.
   ```

2. Check for short-circuit behavior:
   ```typescript
   if (isPublic) {
     this.logger.debug('Route is public, short-circuiting');
     return true;
   }
   ```

### Priority 4: Auth Service Client & Circuit Breaker
**File**: `G:/nexdev/NexusGamesPlatform/agents/white-label-engine/src/clients/auth-service.client.ts`
**Lines**: 77-130

**Investigation Steps**:
1. Log circuit breaker state:
   ```typescript
   async validateToken(token: string): Promise<TokenValidationResponse> {
     const circuitState = this.circuitBreaker.getState('auth-service-validate-token');
     this.logger.debug(`Circuit breaker state: ${circuitState}`);

     if (!token) {
       this.logger.warn('validateToken called with empty token!');
       return { valid: false, error: 'No token provided' };
     }
     // ...
   }
   ```

2. Check for timeout issues:
   ```typescript
   timeout: this.config.timeout, // 5000ms - might be too short
   ```

### Priority 5: Kong Header Validation
**File**: `G:/nexdev/NexusGamesPlatform/agents/white-label-engine/src/common/guards/jwt-auth.guard.ts`
**Lines**: 125-162

**Investigation Steps**:
1. Log Kong validation decisions:
   ```typescript
   private isValidKongRequest(request: Request): boolean {
     const clientIp = request.ip ||
       (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim();

     this.logger.debug(`Kong validation - IP: ${clientIp}, Headers: ${JSON.stringify({
       'x-consumer-custom-id': request.headers['x-consumer-custom-id'],
       'x-forwarded-for': request.headers['x-forwarded-for']
     })}`);

     // ... rest of validation
   }
   ```

---

## Debugging Strategy

### Phase 1: Reproduce and Capture (High Priority)

**Objective**: Capture detailed logs during failure

**Steps**:

1. **Enable Debug Logging**:
   ```bash
   # Set LOG_LEVEL=debug in environment
   kubectl set env deployment/white-label-engine LOG_LEVEL=debug -n applications
   ```

2. **Add Request ID Tracking**:
   ```typescript
   // In main.ts or app.module.ts
   app.use((req, res, next) => {
     req.id = uuid();
     res.setHeader('X-Request-ID', req.id);
     next();
   });
   ```

3. **Instrument Token Extraction**:
   ```typescript
   private extractTokenFromHeader(request: Request): string | undefined {
     const reqId = (request as any).id;

     // Log raw headers object
     this.logger.debug(`[${reqId}] Raw headers object keys: ${Object.keys(request.headers)}`);

     // Try multiple access patterns
     const variations = {
       lowercase: request.headers['authorization'],
       uppercase: request.headers['Authorization'],
       direct: request.headers.authorization,
       getHeader: (request as any).get?.('Authorization'),
     };

     this.logger.debug(`[${reqId}] Authorization variations: ${JSON.stringify(variations)}`);

     const [type, token] = request.headers.authorization?.split(' ') ?? [];

     if (!token) {
       this.logger.error(`[${reqId}] TOKEN EXTRACTION FAILED - Full request: ${JSON.stringify({
         method: request.method,
         url: request.url,
         headers: request.headers,
         ip: request.ip,
       })}`);
     }

     return type === 'Bearer' ? token : undefined;
   }
   ```

4. **Monitor Middleware Chain**:
   ```typescript
   // Add to each middleware and guard
   const timestamp = Date.now();
   this.logger.debug(`[${reqId}][${timestamp}] ${this.constructor.name} - START`);
   // ... execution ...
   this.logger.debug(`[${reqId}][${Date.now()}] ${this.constructor.name} - END (${Date.now() - timestamp}ms)`);
   ```

### Phase 2: Identify Pattern (Medium Priority)

**Objective**: Determine if failures correlate with specific conditions

**Collect Metrics**:

1. **Request Characteristics**:
   - Time of day
   - Request rate (high load vs low load)
   - Client IP/location
   - Tenant being accessed
   - Endpoint being called

2. **System State**:
   - Circuit breaker state
   - Database query latency
   - Auth service response time
   - Memory/CPU usage

3. **Timing Analysis**:
   ```typescript
   const metrics = {
     middlewareStart: Date.now(),
     middlewareEnd: 0,
     guardStart: 0,
     headerAccessTime: 0,
     tokenExtractionTime: 0,
     validationTime: 0,
   };

   // Log at each step and analyze timing correlations
   ```

### Phase 3: Test Hypotheses (High Priority)

**Test 1: Case-Sensitivity**
```typescript
// Temporary fix to test
private extractTokenFromHeader(request: Request): string | undefined {
  // Try all case variations
  const authHeader = Object.entries(request.headers)
    .find(([key]) => key.toLowerCase() === 'authorization')?.[1] as string;

  if (!authHeader) {
    this.logger.warn('Authorization header not found in any case variation');
    return undefined;
  }

  const [type, token] = authHeader.split(' ');
  return type === 'Bearer' ? token : undefined;
}
```

**Test 2: Middleware Timing**
```typescript
// Skip async operations temporarily to test timing
async use(req: Request, res: Response, next: NextFunction) {
  // Comment out all async DB queries
  // Just set a default tenant for testing
  if (req.headers['x-tenant-id']) {
    req.tenantId = req.headers['x-tenant-id'] as string;
  }
  next(); // Immediate next() call
}
```

**Test 3: Circuit Breaker**
```typescript
// Temporarily disable circuit breaker
async validateToken(token: string): Promise<TokenValidationResponse> {
  // Direct call without circuit breaker
  const result = await firstValueFrom(
    this.httpService.post(/* ... */),
  );
  return result.data;
}
```

**Test 4: Guard Order**
```typescript
// Temporarily apply guards in different order
// Move JwtAuthGuard to execute LAST instead of FIRST
```

### Phase 4: Implement Fix (Based on Root Cause)

**Fix Option 1: Case-Insensitive Header Access**
```typescript
private extractTokenFromHeader(request: Request): string | undefined {
  // Node.js IncomingMessage.headers are always lowercase
  // But be defensive
  const authHeader = (request.headers['authorization'] ||
                     request.headers['Authorization']) as string;

  if (!authHeader) {
    return undefined;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    this.logger.warn(`Invalid authorization format: ${parts[0]}`);
    return undefined;
  }

  return parts[1];
}
```

**Fix Option 2: Synchronous Header Check**
```typescript
async canActivate(context: ExecutionContext): Promise<boolean> {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

  // IMMEDIATE header check before any async operations
  const authHeader = request.headers['authorization'] as string;
  if (!authHeader) {
    this.logger.warn('No authorization header present');
    throw new UnauthorizedException('No authorization token provided');
  }

  // Now extract token
  const token = this.extractTokenFromHeader(request);
  // ...
}
```

**Fix Option 3: Defer Middleware Async Operations**
```typescript
async use(req: Request, res: Response, next: NextFunction) {
  // Call next() IMMEDIATELY
  next();

  // Perform tenant resolution ASYNCHRONOUSLY without blocking
  setImmediate(async () => {
    // ... async DB queries ...
    // Attach tenant to request for later use
  });
}
```

**Fix Option 4: Add Request Header Validation Middleware**
```typescript
// Early in the chain, validate headers exist
app.use((req, res, next) => {
  if (!req.headers.authorization && !req.path.startsWith('/health')) {
    // Freeze headers to prevent modification
    Object.freeze(req.headers);
  }
  next();
});
```

---

## Prevention Recommendations

### 1. **Header Access Standardization**
Create a utility function:
```typescript
// common/utils/request.utils.ts
export function getAuthorizationHeader(request: Request): string | undefined {
  // Always use lowercase (Express standard)
  return request.headers['authorization'] as string;
}

export function getBearerToken(request: Request): string | undefined {
  const authHeader = getAuthorizationHeader(request);
  if (!authHeader?.startsWith('Bearer ')) {
    return undefined;
  }
  return authHeader.substring(7);
}
```

### 2. **Request Lifecycle Logging**
Add comprehensive request lifecycle tracking:
```typescript
// interceptors/logging.interceptor.ts
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const reqId = uuid();
    request.id = reqId;

    const checkpoint = {
      id: reqId,
      method: request.method,
      url: request.url,
      hasAuthHeader: !!request.headers['authorization'],
      timestamp: Date.now(),
    };

    logger.debug('Request started', checkpoint);

    return next.handle().pipe(
      tap(() => logger.debug('Request completed', {
        ...checkpoint,
        duration: Date.now() - checkpoint.timestamp
      })),
      catchError(err => {
        logger.error('Request failed', { ...checkpoint, error: err.message });
        throw err;
      }),
    );
  }
}
```

### 3. **Circuit Breaker Monitoring**
Add alerts for circuit breaker state changes:
```typescript
private transitionState(circuitName: string, newState: CircuitState): void {
  // ... existing code ...

  // Alert on state changes
  if (newState === CircuitState.OPEN) {
    this.logger.error(`ALERT: Circuit ${circuitName} OPENED - service degraded`);
    // Send to monitoring system
  }
}
```

### 4. **Header Immutability**
Prevent header modification:
```typescript
// In app.module.ts configure()
configure(consumer: MiddlewareConsumer) {
  consumer
    .apply((req, res, next) => {
      // Make headers immutable
      Object.freeze(req.headers);
      next();
    })
    .forRoutes('*')
    .apply(TenantResolverMiddleware)
    .forRoutes('*');
}
```

### 5. **Async Operation Optimization**
Optimize tenant resolver:
```typescript
async use(req: Request, res: Response, next: NextFunction) {
  // Quick exit for routes that don't need tenant
  if (this.shouldSkip(req.path)) {
    return next();
  }

  // Parallel queries instead of sequential
  const [customDomain, subdomain] = await Promise.allSettled([
    this.resolveDomain(req.hostname),
    this.resolveSubdomain(req.hostname),
  ]);

  // Use first successful result
  // ... rest of logic

  next();
}
```

---

## Testing Checklist

- [ ] Add debug logging to token extraction
- [ ] Monitor middleware execution timing
- [ ] Check circuit breaker state during failures
- [ ] Test with high request concurrency
- [ ] Test with slow database responses
- [ ] Verify header case-sensitivity handling
- [ ] Check Kong header forwarding
- [ ] Test with different HTTP clients
- [ ] Monitor memory/CPU during failures
- [ ] Test failover when auth-service is slow
- [ ] Verify behavior under rate limiting
- [ ] Test with multiple concurrent tenants

---

## Related Files

- `/src/common/guards/jwt-auth.guard.ts` - Token extraction logic
- `/src/clients/auth-service.client.ts` - Auth service integration
- `/src/middleware/tenant-resolver.middleware.ts` - Async middleware
- `/src/app.module.ts` - Guard registration and middleware setup
- `/src/common/resilience/circuit-breaker.service.ts` - Circuit breaker logic
- `/src/main.ts` - CORS and global configuration

---

## Next Steps

1. **IMMEDIATE**: Deploy debug logging to production
2. **WITHIN 24H**: Analyze logs to identify pattern
3. **WITHIN 48H**: Implement targeted fix based on root cause
4. **WITHIN 1 WEEK**: Add monitoring and alerting
5. **WITHIN 2 WEEKS**: Implement prevention measures

