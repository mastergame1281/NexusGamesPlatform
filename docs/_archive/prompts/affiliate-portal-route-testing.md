# Affiliate Portal Route Testing & Debugging Prompt

## Objective
Systematically test the affiliate portal at https://affiliate.staging.mmmbet.xyz/ and identify all routing issues (404 errors). Ensure 100% of frontend endpoints have matching Kong routes and backend services.

## Architecture Overview
**Flow**: Frontend (AKS frontend-app) → Kong Gateway → Backend Services (partner-matrix, etc.)

**Current Issue**: Multiple 404 status code errors indicating route mismatches

## Test Credentials
- **URL**: https://affiliate.staging.mmmbet.xyz/
- **Username**: aftest
- **Password**: 1234567890
- **Tenant**: mmmbet

## Resources
- **Frontend Endpoints**: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints`
- **Architecture Docs**: `docs\architecture`
- **Kong Admin**: `http://localhost:8001` (via port-forward)
- **Backend Services**: Listed in infrastructure section below

## Testing Methodology

### Phase 1: Browser Setup & Login
1. Use Chrome-in-Claude to navigate to https://affiliate.staging.mmmbet.xyz/
2. Complete login with provided credentials
3. Verify successful authentication and dashboard access
4. Take screenshot of main dashboard for reference

### Phase 2: Systematic UI Testing
For EACH menu item and submenu:
1. **Navigate** to the section
2. **Identify** all interactive elements:
   - Buttons (Add, Edit, View, Delete, etc.)
   - Forms (Create, Update)
   - List/Table actions
   - Search/Filter functions
3. **Click** each element and capture network requests
4. **Document** any 404 errors with:
   - UI element that triggered it
   - Request URL
   - Expected endpoint
   - Actual response

### Phase 3: Endpoint Verification
For each failed request:

#### Step 3.1: Check Frontend Endpoint Definition
- Navigate to `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints`
- Find the corresponding API endpoint file
- Verify the URL path, method, and parameters
- Example structure to look for:
  ```typescript
  export const AFFILIATE_ENDPOINTS = {
    getProfile: '/partner/api/v1/profile',
    updateProfile: '/partner/api/v1/profile',
    // etc...
  }
  ```

#### Step 3.2: Verify Kong Route Exists
Run the following command to check Kong routes:
```bash
kubectl port-forward -n applications svc/kong-proxy 8001:8001
curl http://localhost:8001/routes | python -m json.tool | grep -A 10 "<endpoint-path>"
```

**What to check:**
- Does a route exist for this path?
- What service does it route to?
- Are there path stripping rules?
- Is the HTTP method correct?

**Example Kong route structure:**
```json
{
  "name": "partner-profile-route",
  "paths": ["/partner/api/v1/profile"],
  "methods": ["GET", "PUT"],
  "service": {
    "id": "partner-matrix-service"
  },
  "strip_path": false
}
```

#### Step 3.3: Check Backend Service
If Kong route exists, verify the backend service:

```bash
# Get partner-matrix pod
kubectl get pods -n applications | grep partner-matrix

# Check service logs for the specific endpoint
kubectl logs -n applications <partner-matrix-pod> --tail=100 | grep "/api/v1/profile"

# Test direct service call (bypass Kong)
kubectl exec -n applications <partner-matrix-pod> -- curl -X GET http://localhost:3000/api/v1/profile
```

**What to check:**
- Does the controller/route exist in backend code?
- Are there authentication/authorization guards blocking it?
- Is the endpoint path exactly matching?

### Phase 4: Issue Classification & Reporting

Classify each issue as one of:

#### Type A: Missing Kong Route
- **Symptom**: 404 from Kong, no route found
- **Evidence**: `curl http://localhost:8001/routes` does not show the path
- **Fix Required**: Add Kong route configuration
- **Report Template**:
  ```
  MISSING KONG ROUTE
  UI: [Menu > Submenu > Button]
  Frontend calls: [METHOD] [URL]
  Kong status: No route found
  Expected service: [service-name]
  Priority: [High/Medium/Low]
  ```

#### Type B: Kong Route → Wrong Service
- **Symptom**: 404 from backend service
- **Evidence**: Kong route exists but points to wrong service
- **Fix Required**: Update Kong route service mapping
- **Report Template**:
  ```
  INCORRECT ROUTE MAPPING
  UI: [Menu > Submenu > Button]
  Frontend calls: [METHOD] [URL]
  Kong route: Exists, routes to [wrong-service]
  Should route to: [correct-service]
  Priority: [High/Medium/Low]
  ```

#### Type C: Missing Backend Endpoint
- **Symptom**: Kong routes correctly, but backend returns 404
- **Evidence**: Backend service logs show "Cannot GET /api/v1/endpoint"
- **Fix Required**: Implement backend endpoint
- **Report Template**:
  ```
  MISSING BACKEND ENDPOINT
  UI: [Menu > Submenu > Button]
  Frontend calls: [METHOD] [URL]
  Kong route: Correct, routes to [service-name]
  Backend status: Endpoint not implemented
  Controller needed: [controller-name]
  Priority: [High/Medium/Low]
  ```

#### Type D: Frontend → Backend Path Mismatch
- **Symptom**: Frontend calls wrong path
- **Evidence**: Frontend endpoint doesn't match any Kong route or backend
- **Fix Required**: Update frontend endpoint definition
- **Report Template**:
  ```
  FRONTEND PATH ERROR
  UI: [Menu > Submenu > Button]
  Frontend calls: [METHOD] [WRONG-URL]
  Should call: [METHOD] [CORRECT-URL]
  Priority: [High/Medium/Low]
  ```

## Testing Checklist

### Dashboard Section
- [ ] Load dashboard widgets
- [ ] View statistics/metrics
- [ ] Refresh data button
- [ ] Date range filters

### Profile/Settings Section
- [ ] View profile
- [ ] Edit profile button
- [ ] Update profile form submission
- [ ] Change password
- [ ] View account settings

### Affiliates Management (if applicable)
- [ ] List affiliates
- [ ] Search/filter affiliates
- [ ] View affiliate details
- [ ] Add new affiliate button
- [ ] Create affiliate form
- [ ] Edit existing affiliate
- [ ] Delete affiliate

### Commissions Section
- [ ] View commission reports
- [ ] Filter by date range
- [ ] Export commission data
- [ ] View commission details

### Marketing Materials Section
- [ ] View available materials
- [ ] Generate tracking links
- [ ] Copy promotional codes
- [ ] Download assets

### Reports Section
- [ ] Performance reports
- [ ] Traffic reports
- [ ] Conversion reports
- [ ] Export reports (CSV/PDF)
- [ ] Custom date range selection

### Payments/Payouts Section
- [ ] View payment history
- [ ] Request payout button
- [ ] View payout details
- [ ] Update payment method

### Referrals/Downlines Section
- [ ] View referral tree
- [ ] View downline list
- [ ] Referral statistics
- [ ] Generate referral link

## Current Infrastructure

### Backend Services (applications namespace)
```
admin-portal-frontend-app                   ClusterIP      172.16.150.106
aggregator-integration-nexusgames-service   ClusterIP      172.16.238.48    3000/TCP,9090/TCP
analytics-platform-nexusgames-service       ClusterIP      172.16.239.55    3000/TCP,9090/TCP
auth-service-nexusgames-service             ClusterIP      172.16.118.206   3000/TCP,9090/TCP
bonus-engine-nexusgames-service             ClusterIP      172.16.242.188   3000/TCP,9090/TCP
content-service-nexusgames-service          ClusterIP      172.16.213.115   3000/TCP,9090/TCP
free-rounds-nexusgames-service              ClusterIP      172.16.88.250    3000/TCP,9090/TCP
game-catalog-nexusgames-service             ClusterIP      172.16.120.144   3000/TCP,9090/TCP
provider-integration-nexusgames-service     ClusterIP      172.16.165.7     3000/TCP,9090/TCP
session-service-nexusgames-service          ClusterIP      172.16.136.120   3000/TCP,9090/TCP
white-label-engine-nexusgames-service       ClusterIP      172.16.170.158   3000/TCP,9090/TCP
```

**Note**: partner-matrix service is missing from the list above - verify deployment status

### Expected Service Mapping
- `/partner/*` → partner-matrix-nexusgames-service
- `/auth/*` → auth-service-nexusgames-service
- `/commission/*` → partner-matrix-nexusgames-service (or dedicated service)
- `/payment/*` → money-matrix-nexusgames-service (not shown in list)
- `/reports/*` → analytics-platform-nexusgames-service or partner-matrix

## Success Criteria

✅ **100% Coverage**: All UI elements tested and documented
✅ **Complete Inventory**: All 404 errors catalogued with root cause
✅ **Actionable Reports**: Each issue has clear fix requirement
✅ **Priority Assigned**: Critical user flows identified
✅ **Zero Ambiguity**: No "unknown" error types remain

## Execution Notes

1. **Use Browser DevTools**: Monitor Network tab for all requests
2. **Capture Screenshots**: Document each error for visual reference
3. **Test in Order**: Follow user journey from login → most common flows → edge cases
4. **Note Workarounds**: If any features work via alternative paths, document them
5. **Check Console Errors**: Frontend errors might provide additional context

## Tools Required

- Chrome-in-Claude for browser automation
- kubectl for Kubernetes cluster access
- curl/httpie for API testing
- Text editor for report compilation
- Screenshots tool for visual documentation

## Deliverable

Create a structured report:

```markdown
# Affiliate Portal Route Testing Report

## Executive Summary
- Total UI elements tested: [X]
- Total 404 errors found: [Y]
- Missing Kong routes: [Z]
- Missing backend endpoints: [W]
- Frontend path errors: [V]

## Critical Issues (Blocking core features)
[List issues that prevent essential user flows]

## High Priority Issues (Degraded UX)
[List issues affecting important but non-essential features]

## Low Priority Issues (Minor features)
[List issues in rarely-used features]

## Detailed Findings
[Type A issues]
[Type B issues]
[Type C issues]
[Type D issues]

## Recommended Fix Order
1. [First batch of fixes - most impactful]
2. [Second batch]
3. [Third batch]

## Notes
[Any additional observations, workarounds discovered, etc.]
```
