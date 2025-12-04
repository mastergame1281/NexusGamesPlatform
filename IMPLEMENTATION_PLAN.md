# NexusGames Centralized Auth Service - Implementation Plan

This document outlines the phased implementation plan for migrating to the centralized authentication service.

## Overview

The NexusGames platform is transitioning from fragmented, service-specific authentication to a centralized auth service. This provides:

- **Single Source of Truth**: One service handles all authentication
- **Consistent Security**: Uniform token management and validation
- **Provider Integration**: Centralized GSC, payment provider, and OAuth handling
- **Scalability**: Independent scaling of auth workload
- **Maintainability**: One codebase for auth logic

## Implementation Phases

### Phase 1: Foundation (Week 1-2)

**Goal**: Deploy auth-service alongside existing services without breaking changes.

#### Tasks

1. **Deploy Auth Service to Staging**
   - Build and push Docker image
   - Create Kubernetes secrets and configmaps
   - Deploy to staging namespace
   - Verify health checks and basic functionality
   - **Success Criteria**: Auth service responds to health checks, Swagger docs accessible

2. **Set Up Redis Session Store**
   - Verify Redis connectivity
   - Test session creation/retrieval
   - Configure session TTL and limits
   - **Success Criteria**: Sessions persist across pod restarts

3. **Deploy Shared Auth Library**
   - Build `@nexusgames/auth-common`
   - Publish to internal npm registry or use local linking
   - **Success Criteria**: Library importable from other services

4. **Testing**
   - Unit tests for token service
   - Unit tests for session service
   - Integration tests for Redis
   - **Success Criteria**: >80% code coverage

### Phase 2: Provider Authentication (Week 3-4)

**Goal**: Migrate GSC and payment provider authentication to auth-service.

#### Tasks

1. **Implement GSC Adapter**
   - Copy and enhance GSC signature logic from casino-engine
   - Configure GSC credentials in secrets
   - Add IP whitelist configuration
   - **Success Criteria**: GSC callbacks verified successfully

2. **Update Casino Engine**
   - Remove GSC auth guard from casino-engine
   - Route GSC callbacks through auth-service
   - Test GSC getbalance, withdraw, deposit callbacks
   - **Success Criteria**: All GSC callbacks work without errors

3. **Implement Payment Provider Adapters**
   - Stripe webhook verification
   - Custom payment provider signature verification
   - Configure provider credentials
   - **Success Criteria**: Payment webhooks verified

4. **Kong Routing for Providers**
   - Create Kong routes for provider callbacks
   - Route `/callbacks/*` to auth-service
   - Bypass JWT for callback routes
   - **Success Criteria**: Callbacks reach auth-service

### Phase 3: OAuth & SSO Integration (Week 5-6)

**Goal**: Enable social login and enterprise SSO.

#### Tasks

1. **Configure OAuth Providers**
   - Register Google OAuth app
   - Register Facebook OAuth app
   - Configure callback URLs
   - Store credentials in Kubernetes secrets
   - **Success Criteria**: OAuth consent screens functional

2. **Implement Account Linking**
   - Database schema for social account links
   - Link existing player to social account
   - Handle social-only registrations
   - **Success Criteria**: Players can link Google/Facebook accounts

3. **SAML for Admins**
   - Configure SAML IdP (e.g., Azure AD)
   - Test SAML login flow
   - Map SAML attributes to admin roles
   - **Success Criteria**: Admins can SSO with enterprise credentials

4. **Frontend Integration**
   - Update player portal with social login buttons
   - Update admin portal with SSO option
   - Handle OAuth callback redirects
   - **Success Criteria**: End-to-end OAuth flows work

### Phase 4: MFA Implementation (Week 7)

**Goal**: Enable optional multi-factor authentication for all users.

#### Tasks

1. **MFA Enrollment**
   - QR code generation for TOTP
   - Recovery code generation
   - Database schema for MFA data
   - **Success Criteria**: Users can enroll in MFA

2. **MFA Verification**
   - TOTP code verification
   - Recovery code validation
   - Update JWT with mfaVerified claim
   - **Success Criteria**: MFA blocks login until verified

3. **MFA Management**
   - Disable MFA endpoint
   - Regenerate recovery codes
   - MFA status in user profile
   - **Success Criteria**: Users can manage MFA settings

### Phase 5: Token Management (Week 8-9)

**Goal**: Centralize all JWT operations in auth-service.

#### Tasks

1. **Token Issuance**
   - Login endpoint returns tokens from auth-service
   - Registration auto-issues tokens
   - Service token generation for internal calls
   - **Success Criteria**: All tokens issued by auth-service

2. **Token Refresh**
   - Refresh token endpoint
   - Rotate refresh tokens on use
   - Store refresh tokens in Redis
   - **Success Criteria**: Token refresh works seamlessly

3. **Token Revocation**
   - Logout revokes refresh tokens
   - Session termination
   - Bulk revocation (all user sessions)
   - **Success Criteria**: Revoked tokens are invalid

4. **Token Introspection (Internal)**
   - Service-to-service token validation
   - Internal API key authentication
   - Introspection endpoint
   - **Success Criteria**: Services can validate tokens via auth-service

### Phase 6: Kong JWT Plugin (Week 10)

**Goal**: Enable Kong to validate JWTs at the gateway level.

#### Tasks

1. **Configure Kong JWT Plugin**
   - Add JWT secret to Kong
   - Configure JWT plugin for routes
   - Test JWT validation at Kong level
   - **Success Criteria**: Kong validates JWTs correctly

2. **Update Service Guards**
   - Services check Kong headers first
   - Fallback to self-validation (development)
   - Extract user from Kong headers
   - **Success Criteria**: Services trust Kong-validated requests

3. **Test with Real Traffic**
   - Enable JWT plugin for non-critical route
   - Monitor for errors
   - Gradually enable for all routes
   - **Success Criteria**: All routes use Kong JWT validation

4. **Remove Duplicate Auth**
   - Remove JWT validation from individual services
   - Keep only Kong header extraction
   - Clean up unused auth dependencies
   - **Success Criteria**: No duplicate auth logic

### Phase 7: RBAC & Permissions (Week 11-12)

**Goal**: Implement role-based access control with tenant isolation.

#### Tasks

1. **Define Permission Model**
   - Document permission format (resource:action:scope)
   - Define system roles (PLAYER, ADMIN, etc.)
   - Map existing permissions to new format
   - **Success Criteria**: Permission model documented

2. **Implement RBAC Engine**
   - Permission checking service
   - Permission guard
   - Role assignment
   - **Success Criteria**: RBAC checks work

3. **Tenant Isolation**
   - Tenant context extraction
   - Tenant-scoped permissions
   - Tenant validation
   - **Success Criteria**: Users can only access own tenant data

4. **Migrate Existing Auth**
   - gammatrix-core delegates to auth-service
   - partner-matrix delegates to auth-service
   - Update permission checks across services
   - **Success Criteria**: All services use centralized RBAC

### Phase 8: Database Integration (Week 13-14)

**Goal**: Implement database persistence for auth data.

#### Tasks

1. **Database Schema**
   - Create auth_service database
   - User table (players, admins, affiliates)
   - MFA data table
   - Social account links table
   - Audit log table
   - **Success Criteria**: Database schema deployed

2. **TypeORM Entities**
   - User entity
   - MFA entity
   - Social account entity
   - Audit log entity
   - **Success Criteria**: Entities map to tables

3. **Implement Repositories**
   - User repository
   - Session repository (hybrid Redis/DB)
   - Audit repository
   - **Success Criteria**: CRUD operations work

4. **Migrate Placeholder Logic**
   - Replace mock user lookups with database queries
   - Implement actual registration logic
   - Implement actual login validation
   - **Success Criteria**: Real authentication against database

### Phase 9: Audit & Compliance (Week 15)

**Goal**: Implement comprehensive audit logging for security compliance.

#### Tasks

1. **Audit Events**
   - Login success/failure
   - MFA enrollment/verification
   - Password changes
   - Permission changes
   - Token revocation
   - **Success Criteria**: All security events logged

2. **Audit Storage**
   - Store audit logs in database
   - Optional: Forward to SIEM
   - Retention policy
   - **Success Criteria**: Audit logs queryable

3. **Compliance Reports**
   - Failed login attempts report
   - MFA adoption report
   - Access control audit
   - **Success Criteria**: Compliance reports generated

### Phase 10: Production Deployment (Week 16)

**Goal**: Deploy to production with zero downtime.

#### Tasks

1. **Pre-Deployment**
   - Load testing
   - Security audit
   - Penetration testing
   - Performance optimization
   - **Success Criteria**: System handles expected load

2. **Deployment**
   - Blue-green deployment strategy
   - Deploy auth-service to production
   - Enable Kong JWT plugin
   - Monitor for errors
   - **Success Criteria**: Zero downtime deployment

3. **Post-Deployment**
   - Monitor metrics (token issuance rate, session count)
   - Monitor error rates
   - Validate all auth flows
   - **Success Criteria**: All metrics within acceptable ranges

4. **Cleanup**
   - Remove deprecated auth endpoints from services
   - Archive old auth code
   - Update documentation
   - **Success Criteria**: Codebase clean

## Success Criteria by Phase

| Phase | Key Metrics |
|-------|-------------|
| 1 - Foundation | Auth service deployed, health checks passing |
| 2 - Providers | GSC callbacks working, payment webhooks verified |
| 3 - OAuth | Social logins functional, SAML working |
| 4 - MFA | Users can enroll and verify MFA |
| 5 - Tokens | All tokens issued by auth-service |
| 6 - Kong | Kong validates all JWT tokens |
| 7 - RBAC | Permission checks centralized |
| 8 - Database | Auth data persisted in database |
| 9 - Audit | All security events logged |
| 10 - Production | Zero-downtime production deployment |

## Risk Mitigation

### Risk: Token validation failures cause service outages
**Mitigation**:
- Gradual rollout with feature flags
- Fallback to service-level validation during migration
- Comprehensive testing before enabling Kong plugin

### Risk: Session store failures (Redis downtime)
**Mitigation**:
- Redis persistence enabled
- Session replication across Redis nodes
- Graceful degradation (issue new tokens if session lost)

### Risk: Database performance issues
**Mitigation**:
- Index optimization
- Connection pooling
- Read replicas for high-traffic queries
- Caching layer (Redis)

### Risk: Provider callback failures
**Mitigation**:
- Extensive testing with provider sandboxes
- IP whitelist verification
- Detailed error logging
- Rollback plan for casino-engine auth

## Rollback Plans

### If auth-service fails:
1. Scale down auth-service pods
2. Disable Kong JWT plugin
3. Re-enable service-level authentication temporarily
4. Investigate and fix issues
5. Redeploy

### If GSC callbacks fail:
1. Route callbacks back to casino-engine
2. Restore casino-engine GSC guard
3. Fix auth-service provider adapter
4. Test and redeploy

### If Kong JWT plugin causes issues:
1. Disable JWT plugin
2. Services fallback to self-validation
3. Diagnose Kong configuration
4. Re-enable after fix

## Testing Strategy

### Unit Tests
- All services and adapters
- >80% code coverage
- Mock external dependencies

### Integration Tests
- Token issuance and validation
- Session management
- Provider verification
- OAuth flows

### E2E Tests
- Complete auth flows (register, login, logout)
- MFA enrollment and verification
- Social login flows
- Provider callback handling

### Load Tests
- 1000 concurrent logins
- 10000 token validations/second
- Session creation under load
- Provider callback throughput

### Security Tests
- Penetration testing
- Token tampering tests
- Session hijacking tests
- SQL injection tests
- XSS/CSRF tests

## Monitoring & Alerts

### Metrics to Monitor
- Token issuance rate
- Token validation success rate
- Session creation/termination rate
- Redis memory usage
- Database query latency
- Failed login attempts
- MFA adoption rate
- Provider callback success rate

### Alerts
- High failed login rate (>5% of requests)
- Redis connection failures
- Database connection pool exhaustion
- Token validation errors >1%
- Session store latency >100ms
- Provider callback failures
- Disk space <20%
- Memory usage >80%

## Documentation

- [x] README.md
- [x] DEPLOYMENT_GUIDE.md
- [x] IMPLEMENTATION_PLAN.md (this doc)
- [x] API documentation (Swagger)
- [ ] Architecture decision records (ADRs)
- [ ] Runbook for operations team

## Timeline Summary

- **Phase 1-2**: Foundation & Providers (4 weeks)
- **Phase 3-4**: OAuth & MFA (3 weeks)
- **Phase 5-6**: Token Management & Kong (3 weeks)
- **Phase 7-8**: RBAC & Database (4 weeks)
- **Phase 9-10**: Audit & Production (2 weeks)

**Total: 16 weeks** (4 months)

## Team Responsibilities

- **Backend Team**: Service implementation, API development
- **DevOps Team**: Kubernetes deployment, Kong configuration
- **Frontend Team**: OAuth integration, MFA UI
- **QA Team**: Testing, validation
- **Security Team**: Security audit, penetration testing
- **Product Team**: Requirements, acceptance criteria

## Next Steps

1. Review and approve this plan
2. Set up project in tracking system (Jira/Azure DevOps)
3. Allocate team members
4. Begin Phase 1: Foundation
5. Weekly standup to track progress
6. Bi-weekly demos to stakeholders

---

**Prepared by**: Platform Engineering Team
**Date**: 2025-12-04
**Status**: Ready for Review
