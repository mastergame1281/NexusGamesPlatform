# Auth Service API Reference

## Overview
Authentication and authorization service handling user identity, OAuth, MFA, KYC, roles, and token management.

**Base URL:** `/api/v1`

---

## Authentication Endpoints

### POST /auth/register
Register a new user (player or admin).

**Headers:**
- `X-Tenant-ID`: Tenant identifier (optional, overrides body)

**Request Body:**
```json
{
  "email": "string",
  "username": "string",
  "password": "string",
  "tenantId": "string"
}
```

**Response:** `201 Created`
```json
{
  "id": "string",
  "email": "string",
  "accessToken": "string",
  "refreshToken": "string"
}
```

---

### POST /auth/login
Login user (player).

**Headers:**
- `X-Tenant-ID`: Tenant identifier (optional, overrides body)

**Request Body:**
```json
{
  "email": "string",
  "password": "string",
  "tenantId": "string"
}
```

**Response:** `200 OK`
```json
{
  "accessToken": "string",
  "refreshToken": "string",
  "user": {
    "id": "string",
    "email": "string",
    "type": "player"
  }
}
```

---

### POST /auth/admin/login
Login admin user.

**Headers:**
- `X-Tenant-ID`: Tenant identifier

**Request Body:**
```json
{
  "email": "string",
  "password": "string",
  "tenantId": "string"
}
```

**Response:** `200 OK`
```json
{
  "accessToken": "string",
  "refreshToken": "string",
  "user": {
    "id": "string",
    "email": "string",
    "type": "admin",
    "roles": ["string"]
  }
}
```

---

### POST /auth/logout
Logout current user and invalidate token.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "message": "Logged out successfully"
}
```

---

### GET /auth/me
Get current user profile.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "id": "string",
  "email": "string",
  "username": "string",
  "type": "player|admin",
  "tenantId": "string"
}
```

---

### GET /auth/admin/profile
Get admin profile with roles and permissions.

**Auth:** Bearer token required (admin)

**Response:** `200 OK`
```json
{
  "id": "string",
  "email": "string",
  "type": "admin",
  "roles": ["string"],
  "permissions": ["string"]
}
```

---

### POST /auth/refresh
Refresh access token using refresh token.

**Request Body:**
```json
{
  "refreshToken": "string"
}
```

**Response:** `200 OK`
```json
{
  "accessToken": "string"
}
```

---

### POST /auth/change-password
Change user password.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "oldPassword": "string",
  "newPassword": "string"
}
```

**Response:** `200 OK`

---

## OAuth Endpoints

### GET /auth/oauth/google
Initiate Google OAuth flow. Redirects to Google authentication.

**Public endpoint**

---

### GET /auth/oauth/google/callback
Google OAuth callback handler. Redirects to frontend with tokens.

**Public endpoint**

---

### GET /auth/oauth/facebook
Initiate Facebook OAuth flow.

**Public endpoint**

---

### GET /auth/oauth/facebook/callback
Facebook OAuth callback handler.

**Public endpoint**

---

### GET /auth/oauth/saml
Initiate SAML SSO flow.

**Public endpoint**

---

### GET /auth/oauth/saml/callback
SAML SSO callback handler.

**Public endpoint**

---

## Admin Management

### POST /admin/users
Create new admin user.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Request Body:**
```json
{
  "email": "string",
  "username": "string",
  "password": "string",
  "roles": ["string"],
  "tenantId": "string"
}
```

**Response:** `201 Created`

---

### GET /admin/users
List all admin users.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Query Parameters:**
- `tenantId` (optional): Filter by tenant (super_admin only)
- `status` (optional): Filter by status (active, inactive, suspended)

**Response:** `200 OK`

---

### GET /admin/users/:id
Get admin user by ID.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Response:** `200 OK`

---

### PUT /admin/users/:id
Update admin user.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Request Body:**
```json
{
  "email": "string",
  "username": "string",
  "roles": ["string"],
  "status": "active|inactive|suspended"
}
```

**Response:** `200 OK`

---

### POST /admin/users/:id/reset-password
Reset admin user password.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Request Body:**
```json
{
  "newPassword": "string"
}
```

**Response:** `200 OK`

---

### DELETE /admin/users/:id
Deactivate admin user.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Response:** `200 OK`

---

## Role Management (RBAC)

### POST /roles
Create a new role.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Request Body:**
```json
{
  "name": "string",
  "description": "string",
  "permissions": ["resource:action"],
  "tenantId": "string"
}
```

**Response:** `201 Created`

---

### GET /roles
List all roles.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`, `admin`

**Query Parameters:**
- `tenantId` (optional): Filter by tenant

**Response:** `200 OK`

---

### GET /roles/permissions
Get all available permissions.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`, `admin`

**Response:** `200 OK`
```json
{
  "permissions": ["string"],
  "format": "resource:action or resource:action1,action2",
  "wildcards": ["*:*", "resource:*"]
}
```

---

### GET /roles/:id
Get role by ID.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`, `admin`

**Response:** `200 OK`

---

### PUT /roles/:id
Update a role.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Response:** `200 OK`

---

### DELETE /roles/:id
Delete a role.

**Auth:** Bearer token required
**Roles:** `super_admin`, `tenant_admin`

**Response:** `200 OK`

---

### POST /roles/check-permission
Check if user has specific permission.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "permission": "resource:action"
}
```

**Response:** `200 OK`
```json
{
  "hasPermission": true,
  "permission": "resource:action"
}
```

---

## MFA (Multi-Factor Authentication)

### POST /auth/mfa/enroll
Enroll in MFA (generate secret and QR code).

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "secret": "string",
  "qrCode": "data:image/png;base64,...",
  "recoveryCodes": ["string"],
  "message": "Scan QR code with your authenticator app"
}
```

---

### POST /auth/mfa/verify
Verify TOTP code to complete MFA enrollment.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "code": "123456"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "message": "MFA verification successful"
}
```

---

### POST /auth/mfa/disable
Disable MFA for user.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "code": "123456"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "message": "MFA disabled successfully"
}
```

---

## KYC (Know Your Customer)

### POST /kyc/verify/initiate
Initiate KYC verification process.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "verificationType": "IDENTITY|ADDRESS|DOCUMENT",
  "callbackUrl": "string",
  "successUrl": "string",
  "errorUrl": "string",
  "metadata": {}
}
```

**Response:** `201 Created`
```json
{
  "id": "string",
  "verificationType": "string",
  "status": "PENDING",
  "redirectUrl": "string",
  "createdAt": "ISO8601"
}
```

---

### POST /kyc/documents/submit
Submit document for KYC verification.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "verificationId": "string",
  "documentType": "PASSPORT|ID_CARD|DRIVERS_LICENSE|UTILITY_BILL",
  "fileName": "string",
  "mimeType": "string",
  "fileSize": 0,
  "fileUrl": "string",
  "base64Data": "string"
}
```

**Response:** `201 Created`

---

### GET /kyc/verify/status
Get all verifications for current player.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /kyc/verify/:verificationId
Get specific verification status.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /kyc/verify/check-level
Check if player meets KYC level requirement.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "level": "LEVEL_1|LEVEL_2|LEVEL_3"
}
```

**Response:** `200 OK`
```json
{
  "isVerified": true,
  "currentLevel": "LEVEL_2",
  "requestedLevel": "LEVEL_1"
}
```

---

### GET /kyc/level
Get current KYC level for player.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "playerId": "string",
  "currentLevel": "LEVEL_1"
}
```

---

### GET /kyc/documents
Get all documents for current player.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /kyc/screening/pep
Perform PEP (Politically Exposed Person) screening.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "firstName": "string",
  "lastName": "string",
  "dateOfBirth": "ISO8601",
  "country": "string"
}
```

**Response:** `200 OK`

---

### POST /kyc/screening/sanctions
Perform sanctions screening.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "firstName": "string",
  "lastName": "string",
  "dateOfBirth": "ISO8601",
  "country": "string"
}
```

**Response:** `200 OK`

---

## Internal API (Service-to-Service)

### POST /internal/tokens/introspect
Introspect and validate JWT token.

**Auth:** Internal API Key (X-Internal-Api-Key header)

**Request Body:**
```json
{
  "token": "string"
}
```

**Response:** `200 OK`
```json
{
  "valid": true,
  "payload": {
    "sub": "string",
    "email": "string",
    "type": "player|admin|affiliate|service",
    "tenantId": "string",
    "roles": ["string"],
    "permissions": ["string"]
  }
}
```

---

### GET /internal/users/:userId
Get user profile for service-to-service operations.

**Auth:** Internal API Key

**Response:** `200 OK`

---

### POST /internal/users/sync
Sync user from external service (gammatrix-core).

**Auth:** Internal API Key

**Request Body:**
```json
{
  "id": "string",
  "email": "string",
  "username": "string",
  "passwordHash": "string",
  "type": "player|admin|affiliate|service",
  "status": "string",
  "tenantId": "string",
  "metadata": {}
}
```

**Response:** `200 OK`

---

### GET /internal/health
Internal API health check.

**Auth:** Internal API Key

**Response:** `200 OK`

---

### POST /internal/tokens/service
Generate service token for microservice communication.

**Auth:** Internal API Key

**Request Body:**
```json
{
  "serviceName": "string"
}
```

**Response:** `200 OK`
```json
{
  "serviceToken": "string"
}
```

---

### POST /internal/providers/verify
Verify request from external provider.

**Auth:** Internal API Key

**Request Body:**
```json
{
  "providerType": "string",
  "body": {}
}
```

**Response:** `200 OK`

---

### GET /internal/providers/registered
Get list of registered providers.

**Auth:** Internal API Key

**Response:** `200 OK`
```json
{
  "providers": ["string"]
}
```

---

## Total Endpoints: 52
