# Jira Issues Backlog

## NEXUS-001: Implement Admin User Authentication System

**Priority:** High
**Type:** Feature
**Component:** gammatrix-core
**Status:** To Do

### Description
The admin portal requires authentication but the backend has no admin user management. Need to implement:

1. **Database Changes:**
   - Create `admin_users` table with fields: id, email, password_hash, name, role, permissions, status, created_at, updated_at
   - Or add role/permissions columns to existing players table

2. **API Endpoints:**
   - `POST /api/v1/auth/admin/register` - Register new admin (protected/seeded)
   - Existing `POST /api/v1/auth/admin/login` - needs admin_users support

3. **Auth Service Changes:**
   - Implement `adminLogin()` to authenticate against admin_users table
   - Add admin JWT claims (role, permissions)
   - Password hashing with bcrypt

4. **Security:**
   - Admin registration should be protected (env flag or superadmin only)
   - Implement role-based access control (RBAC)

### Acceptance Criteria
- [ ] Admin users can be created via API or seed script
- [ ] Admin login returns JWT with admin claims
- [ ] Admin portal can authenticate successfully
- [ ] Role-based permissions enforced on protected endpoints

### Technical Notes
- Current auth.controller.ts has `adminLogin()` stub but no backing implementation
- Players table not suitable for admins (different fields/requirements)
- Consider using separate admin_users entity

### Related Files
- `agents/gammatrix-core/src/modules/auth/auth.controller.ts`
- `agents/gammatrix-core/src/modules/auth/auth.service.ts`
- `agents/admin-portal/BACKEND_INTEGRATION.md`

---

## NEXUS-002: Fix Kong Gateway Service Port Configurations

**Priority:** Medium
**Type:** Bug
**Component:** Infrastructure
**Status:** Done

### Description
Several Kong services were misconfigured with wrong upstream ports causing "name resolution failed" errors.

### Resolution
- Updated gammatrix-core service port from 3000 to 8001 via Kong Admin API

### Remaining Issues
- Some services still point to `localhost` instead of K8s service DNS
- Need to verify all service configurations match actual deployments

---
