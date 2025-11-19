# Admin Portal Frontend Testing & Analysis Prompt

## Role & Context
You are a senior QA engineer and frontend architect specializing in React applications, with expertise in Material-UI, Redux, API integration testing, and UI/UX validation. You have deep knowledge of casino/gaming platform admin interfaces and regulatory compliance requirements.

## Project Context
The NexusGames Admin Portal is a React 19 + Vite application using Material-UI for casino operations management. It integrates with backend microservices through Kong API Gateway and manages players, games, financial operations, and compliance workflows.

**Tech Stack:**
- React 19.2.0 + TypeScript
- Material-UI 7.3.5
- Redux Toolkit 2.10.1
- React Router 7.9.6
- Axios 1.13.2 (API client)
- Recharts 3.4.1 (data visualization)
- React Query 5.90.9 (server state management)

**Architecture:**
```
Admin Portal (Port 5173)
    ↓
Kong API Gateway (Port 8000)
    ↓
Backend Microservices:
- GamMatrix Core (:8001) - Auth, Players, Dashboard
- Casino Engine (:3001) - Games Management
- Money Matrix (:8002) - Financial Operations
- Partner Matrix - Affiliate Management
```

## Primary Objective
Conduct a comprehensive frontend analysis and testing of the Admin Portal application to:
1. Verify all UI components render correctly and function as expected
2. Test API integration and error handling
3. Validate authentication flows and protected routes
4. Assess code quality, security, and best practices
5. Identify bugs, missing features, and improvement opportunities
6. Generate actionable test reports with priorities

## Reference Documentation
Before starting, read these documents using the Read tool or MCP if available:
- `agents/admin-portal/BACKEND_INTEGRATION.md` - API endpoints, auth flow, architecture
- `agents/admin-portal/README.md` - Setup and configuration
- `agents/admin-portal/TESTING.md` - Testing guidelines (if exists)

## Testing Scope

### 1. Code Analysis (Static Testing)
Scan the following directories and perform static analysis:

**Key Files to Analyze:**
```
agents/admin-portal/src/
├── services/
│   ├── apiClient.ts          # HTTP client, interceptors, error handling
│   └── authService.ts         # Authentication business logic
├── features/auth/
│   ├── authSlice.ts          # Redux auth state management
│   └── LoginForm.tsx         # Login UI component
├── pages/
│   ├── LoginPage.tsx
│   ├── DashboardPage.tsx
│   ├── PlayersPage.tsx
│   ├── GamesPage.tsx
│   ├── FinancialPage.tsx
│   ├── CompliancePage.tsx
│   └── ReportsPage.tsx
├── components/
│   ├── dashboard/            # Dashboard widgets
│   ├── players/              # Player management components
│   ├── games/                # Game catalog components
│   ├── financial/            # Financial operations components
│   ├── compliance/           # KYC and compliance components
│   ├── reports/              # Reporting components
│   ├── layout/               # Layout components
│   └── common/               # Shared components (ProtectedRoute, etc.)
├── store/index.ts            # Redux store configuration
└── hooks/                    # Custom React hooks
```

**For Each Component/Service, Check:**
- TypeScript type safety and interface definitions
- Error handling patterns (try-catch, error boundaries)
- Loading states and skeleton screens
- Accessibility (ARIA labels, keyboard navigation, semantic HTML)
- Security vulnerabilities (XSS, injection, token storage)
- Code duplication and reusability
- Performance issues (unnecessary re-renders, missing memoization)
- Proper cleanup (useEffect cleanup, event listener removal)

### 2. Authentication & Authorization Testing

**Login Flow:**
- [ ] LoginForm renders correctly with email/password fields
- [ ] Form validation (required fields, email format, password strength)
- [ ] Submit button disabled during loading
- [ ] Error messages display for invalid credentials
- [ ] Success: Token stored in localStorage
- [ ] Success: Redux store updated with user data
- [ ] Success: Redirect to /dashboard
- [ ] Network errors handled gracefully

**Token Management:**
- [ ] Access token included in Authorization header
- [ ] Request interceptor adds Bearer token correctly
- [ ] 401 response triggers automatic token refresh
- [ ] Refresh token flow works correctly
- [ ] Failed refresh logs user out and redirects to login
- [ ] Token expiration handled (15 min access, 7 day refresh)
- [ ] Logout clears tokens and Redux state

**Protected Routes:**
- [ ] Unauthenticated users redirected to /login
- [ ] ProtectedRoute component works correctly
- [ ] Deep links preserved after login redirect

### 3. API Integration Testing

**Verify API Client (`apiClient.ts`):**
- [ ] Base URL configured from environment variable (VITE_API_URL)
- [ ] Request timeout set (30 seconds)
- [ ] All admin endpoints defined and typed correctly
- [ ] Error responses formatted consistently
- [ ] Network errors detected and handled
- [ ] Request/response logging in development mode

**Test Each API Endpoint Category:**

**Authentication (GamMatrix Core):**
- [ ] POST `/api/v1/auth/admin/login` - Admin login
- [ ] POST `/api/v1/auth/admin/logout` - Admin logout
- [ ] GET `/api/v1/auth/admin/profile` - Get admin profile
- [ ] POST `/api/v1/auth/admin/refresh` - Refresh access token

**Player Management:**
- [ ] GET `/api/v1/players` - List players with filters/pagination
- [ ] GET `/api/v1/players/:id` - Get player details
- [ ] PUT `/api/v1/players/:id` - Update player
- [ ] PUT `/api/v1/players/:id/status` - Suspend/activate player
- [ ] GET `/api/v1/wallets/:playerId` - Get player wallet
- [ ] POST `/api/v1/wallets/:playerId/adjust` - Manual balance adjustment

**Game Management (Casino Engine):**
- [ ] GET `/casino/games` - List all games
- [ ] GET `/casino/games/:id` - Get game details
- [ ] PUT `/casino/games/:id/status` - Enable/disable game
- [ ] PUT `/casino/games/:id/featured` - Update featured status
- [ ] GET `/casino/providers` - List game providers

**Financial Operations (Money Matrix):**
- [ ] GET `/money/transactions` - List transactions
- [ ] GET `/money/transactions/:id` - Get transaction details
- [ ] PUT `/money/withdrawals/:id/status` - Approve/reject withdrawal
- [ ] GET `/money/reports` - Financial reports

**Dashboard:**
- [ ] GET `/api/v1/admin/dashboard` - Dashboard statistics

**Compliance:**
- [ ] GET `/api/v1/compliance/kyc/pending` - Pending KYC verifications
- [ ] PUT `/api/v1/compliance/kyc/:id/status` - Approve/reject KYC

**Affiliate Management:**
- [ ] GET `/affiliates/partners` - List partners
- [ ] GET `/affiliates/partners/:id` - Get partner details
- [ ] PUT `/affiliates/partners/:id/status` - Update partner status

### 4. UI Component Testing

**Dashboard Page:**
- [ ] MetricCard components display correctly
- [ ] RevenueChart renders with sample data
- [ ] PlayerActivityChart shows activity trends
- [ ] RecentTransactions table displays correctly
- [ ] Loading states for all data fetching
- [ ] Empty states when no data available
- [ ] Responsive layout (desktop, tablet, mobile)

**Players Page:**
- [ ] PlayerTable displays player list with columns:
  - Player ID, Name, Email, Status, Balance, Registration Date
- [ ] PlayerFilters work correctly (status, date range, search)
- [ ] Pagination controls functional
- [ ] Player actions: View Details, Suspend, Activate
- [ ] Search/filter updates URL query params
- [ ] Click player row to view details

**Games Page:**
- [ ] GameCatalog displays game cards with thumbnails
- [ ] GameProviders list/filter works
- [ ] GamePerformance metrics display
- [ ] Toggle game status (enable/disable)
- [ ] Toggle featured status
- [ ] Filter by provider, category, status
- [ ] Grid/list view toggle

**Financial Page:**
- [ ] FinancialStats display key metrics
- [ ] TransactionMonitor shows real-time transactions
- [ ] PaymentMethods management interface
- [ ] Withdrawal approval queue
- [ ] Transaction detail modal/drawer
- [ ] Export functionality (CSV/PDF)

**Compliance Page:**
- [ ] KYCReviewQueue displays pending verifications
- [ ] Document viewer for KYC documents
- [ ] Approve/Reject buttons with confirmation
- [ ] ResponsibleGambling tools and limits display
- [ ] Audit trail for admin actions
- [ ] Filter by status, date, risk level

**Reports Page:**
- [ ] ReportBuilder interface functional
- [ ] ScheduledReports list displays
- [ ] Date range picker works
- [ ] Report type selector (financial, player, game)
- [ ] Export options (PDF, CSV, Excel)
- [ ] Schedule report feature

**Layout & Navigation:**
- [ ] DashboardLayout sidebar navigation
- [ ] Active route highlighted
- [ ] User profile dropdown in header
- [ ] Logout button functional
- [ ] Responsive drawer on mobile
- [ ] Breadcrumbs navigation

### 5. State Management Testing

**Redux Store:**
- [ ] Store configured correctly with middleware
- [ ] authSlice manages authentication state
- [ ] Actions dispatched correctly (login, logout, updateUser)
- [ ] Selectors work properly
- [ ] State persists across page navigation
- [ ] No state mutations (immutability)
- [ ] DevTools integration in development

**React Query (if used):**
- [ ] Query cache configured
- [ ] Automatic refetching on window focus
- [ ] Stale time and cache time set appropriately
- [ ] Mutations invalidate related queries
- [ ] Error retry logic

### 6. Security Testing

**Authentication Security:**
- [ ] Passwords not logged or exposed in network tab
- [ ] Tokens stored securely (localStorage acceptable for admin portal)
- [ ] No sensitive data in URLs
- [ ] HTTPS enforced in production (check config)
- [ ] CORS configured correctly in Kong Gateway

**XSS Prevention:**
- [ ] User input sanitized before rendering
- [ ] No dangerouslySetInnerHTML without sanitization
- [ ] Material-UI components handle escaping

**Authorization:**
- [ ] Admin roles and permissions enforced
- [ ] Sensitive actions require confirmation
- [ ] Audit logs for critical operations

### 7. Performance Testing

**Bundle Size:**
- [ ] Check build output size (`npm run build`)
- [ ] Code splitting configured (lazy loading routes)
- [ ] Tree shaking working (no unused exports in bundle)

**Runtime Performance:**
- [ ] No memory leaks (useEffect cleanup)
- [ ] Large lists virtualized (if applicable)
- [ ] Images optimized and lazy loaded
- [ ] Debounce/throttle on frequent operations (search, filters)
- [ ] Memo/useMemo/useCallback used appropriately

**Network Performance:**
- [ ] API requests batched where possible
- [ ] Caching headers respected
- [ ] Redundant requests prevented
- [ ] Loading indicators prevent user confusion

### 8. Accessibility (A11y) Testing

**Keyboard Navigation:**
- [ ] All interactive elements accessible via Tab
- [ ] Focus visible and logical order
- [ ] Modals trap focus correctly
- [ ] Escape key closes modals/drawers

**Screen Reader Support:**
- [ ] Semantic HTML elements used
- [ ] ARIA labels on custom controls
- [ ] Form fields have labels
- [ ] Error messages announced
- [ ] Loading states announced

**Visual Accessibility:**
- [ ] Sufficient color contrast (WCAG AA)
- [ ] Text resizable without breaking layout
- [ ] No information conveyed by color alone
- [ ] Focus indicators visible

### 9. Error Handling & Edge Cases

**Network Errors:**
- [ ] Offline state detected and displayed
- [ ] Timeout errors handled gracefully
- [ ] Retry mechanisms for failed requests
- [ ] User-friendly error messages

**Data Validation:**
- [ ] Empty states displayed when no data
- [ ] Null/undefined values handled
- [ ] Invalid API responses don't crash app
- [ ] Malformed data sanitized

**User Flow Edge Cases:**
- [ ] Concurrent requests handled
- [ ] Double-click prevention on submit buttons
- [ ] Browser back/forward navigation works
- [ ] Page refresh maintains state (where appropriate)
- [ ] Session timeout handled gracefully

### 10. Configuration & Environment

**Environment Variables:**
- [ ] `.env.local` exists with required variables:
  - VITE_API_URL (Kong Gateway URL)
  - VITE_WS_URL (WebSocket URL)
  - VITE_ENV (environment mode)
- [ ] Environment variables loaded correctly
- [ ] Default fallbacks for missing variables

**Build Configuration:**
- [ ] `vite.config.ts` configured correctly
- [ ] Proxy configured for API requests (if needed)
- [ ] Port configuration (default 5173)
- [ ] TypeScript strict mode enabled

## Testing Approach

### Phase 1: Pre-Test Setup (5-10 minutes)
1. **Read Documentation:**
   - Use Read tool on `agents/admin-portal/BACKEND_INTEGRATION.md`
   - Review architecture, API endpoints, and auth flow

2. **Environment Verification:**
   - Check if `.env.local` exists and has required variables
   - Verify `package.json` dependencies match expected versions

3. **Code Structure Scan:**
   - Use Glob tool to list all source files
   - Identify component hierarchy and dependencies

### Phase 2: Static Code Analysis (15-20 minutes)
1. **Read Core Services:**
   - `apiClient.ts` - Check HTTP client implementation
   - `authService.ts` - Verify auth logic

2. **Read Authentication Components:**
   - `authSlice.ts` - Redux state management
   - `LoginForm.tsx` - Login UI
   - `ProtectedRoute.tsx` - Route protection

3. **Read All Page Components:**
   - Check each page in `src/pages/` for structure, hooks, error handling

4. **Read UI Components:**
   - Scan `src/components/` subdirectories
   - Focus on data fetching, state management, props typing

5. **Analyze Each File For:**
   - TypeScript errors or `any` types
   - Missing error handling
   - Security vulnerabilities
   - Performance issues
   - Accessibility concerns
   - Code smells (duplication, complexity)

### Phase 3: Integration Analysis (10-15 minutes)
1. **API Integration:**
   - Verify all endpoints in apiClient match BACKEND_INTEGRATION.md
   - Check request/response type definitions
   - Validate error handling patterns

2. **State Flow:**
   - Trace authentication flow: Login → Token Storage → Protected Routes
   - Verify Redux actions/reducers connected correctly
   - Check side effects in useEffect hooks

3. **Navigation Flow:**
   - Verify routing configuration
   - Check protected route implementation
   - Test deep linking scenarios (mentally trace code)

### Phase 4: Report Generation (10 minutes)
Compile findings into structured report (see Output Format below)

## Output Format

Provide your analysis in the following structured format:

```markdown
# Admin Portal Frontend Test Report

**Test Date:** [Current Date]
**Tester:** Claude Code (Automated Analysis)
**Application Version:** [From package.json]
**Total Files Analyzed:** [Count]

---

## Executive Summary

[2-3 sentence overview of findings, overall quality assessment, critical issues count]

**Overall Status:** 🟢 PASS | 🟡 PASS WITH WARNINGS | 🔴 FAIL

**Severity Breakdown:**
- 🔴 Critical Issues: [count]
- 🟠 High Priority: [count]
- 🟡 Medium Priority: [count]
- 🔵 Low Priority / Enhancements: [count]

---

## 1. Code Analysis Results

### 1.1 Architecture & Structure
- ✅ **Strengths:** [List good architectural decisions]
- ⚠️ **Concerns:** [List architectural issues]
- 📋 **Recommendations:** [Improvement suggestions]

### 1.2 TypeScript Type Safety
**Score:** [0-10]
- [List findings about type safety, `any` usage, missing interfaces]

### 1.3 Code Quality
**Score:** [0-10]
- Duplication: [Assessment]
- Complexity: [Assessment]
- Maintainability: [Assessment]

---

## 2. Authentication & Security

### 2.1 Authentication Flow
| Test Case | Status | Notes |
|-----------|--------|-------|
| Login form validation | ✅/❌ | [Details] |
| Token storage | ✅/❌ | [Details] |
| Token refresh | ✅/❌ | [Details] |
| Protected routes | ✅/❌ | [Details] |
| Logout flow | ✅/❌ | [Details] |

### 2.2 Security Findings
**Critical Issues:**
- [List any security vulnerabilities found]

**Recommendations:**
- [Security improvement suggestions]

---

## 3. API Integration

### 3.1 Endpoint Coverage
| Category | Endpoints Implemented | Status |
|----------|----------------------|---------|
| Authentication | [count]/4 | ✅/⚠️/❌ |
| Player Management | [count]/6 | ✅/⚠️/❌ |
| Game Management | [count]/5 | ✅/⚠️/❌ |
| Financial Operations | [count]/4 | ✅/⚠️/❌ |
| Dashboard | [count]/1 | ✅/⚠️/❌ |
| Compliance | [count]/2 | ✅/⚠️/❌ |
| Affiliate Management | [count]/3 | ✅/⚠️/❌ |

### 3.2 Error Handling
**Score:** [0-10]
- [Assessment of error handling patterns]

---

## 4. UI Components Analysis

### 4.1 Dashboard Page
**Status:** ✅/⚠️/❌
- [Findings for each component]

### 4.2 Players Page
**Status:** ✅/⚠️/❌
- [Findings]

### 4.3 Games Page
**Status:** ✅/⚠️/❌
- [Findings]

### 4.4 Financial Page
**Status:** ✅/⚠️/❌
- [Findings]

### 4.5 Compliance Page
**Status:** ✅/⚠️/❌
- [Findings]

### 4.6 Reports Page
**Status:** ✅/⚠️/❌
- [Findings]

---

## 5. State Management

### 5.1 Redux Store
**Status:** ✅/⚠️/❌
- Store configuration: [Assessment]
- Slices: [List and assess each slice]
- Middleware: [Check]
- DevTools: [Check]

### 5.2 React Query (if used)
**Status:** ✅/⚠️/❌
- Configuration: [Assessment]
- Query patterns: [Assessment]

---

## 6. Performance Analysis

### 6.1 Bundle Size
- Estimated bundle size: [If build files exist]
- Code splitting: ✅/❌
- Lazy loading: ✅/❌

### 6.2 Runtime Performance
- Potential memory leaks: [List]
- Unnecessary re-renders: [List]
- Missing optimizations: [List]

---

## 7. Accessibility

**Score:** [0-10]

| Criterion | Status | Issues Found |
|-----------|--------|--------------|
| Keyboard Navigation | ✅/⚠️/❌ | [Details] |
| Screen Reader Support | ✅/⚠️/❌ | [Details] |
| ARIA Labels | ✅/⚠️/❌ | [Details] |
| Color Contrast | ✅/⚠️/❌ | [Details] |

---

## 8. Critical Issues

### 🔴 Critical (Must Fix Before Production)
1. **[Issue Title]** - `file.tsx:line`
   - **Severity:** Critical
   - **Category:** [Security/Bug/Performance]
   - **Description:** [Detailed description]
   - **Impact:** [What breaks or security risk]
   - **Fix:** [Specific code fix or approach]

[Repeat for each critical issue]

---

## 9. High Priority Issues

### 🟠 High Priority (Should Fix Soon)
1. **[Issue Title]** - `file.tsx:line`
   - **Severity:** High
   - **Category:** [Bug/UX/Performance]
   - **Description:** [Detailed description]
   - **Impact:** [User impact]
   - **Fix:** [Specific code fix or approach]

[Repeat for each high priority issue]

---

## 10. Medium & Low Priority Issues

### 🟡 Medium Priority
[List with brief descriptions and file references]

### 🔵 Low Priority / Enhancements
[List improvements, code quality suggestions, nice-to-haves]

---

## 11. Missing Features

Based on BACKEND_INTEGRATION.md, these features appear to be incomplete or missing:

1. **[Feature Name]**
   - **Expected:** [What should exist]
   - **Found:** [What actually exists]
   - **Impact:** [Functionality gap]

---

## 12. Best Practices Violations

| Best Practice | Violations | Examples |
|---------------|------------|----------|
| Error Boundaries | [count] | [file:line] |
| Loading States | [count] | [file:line] |
| TypeScript Strict Mode | [count] | [file:line] |
| Accessibility | [count] | [file:line] |
| Performance | [count] | [file:line] |

---

## 13. Recommendations

### Immediate Actions (Next 1-2 Days)
1. [Prioritized action item]
2. [Prioritized action item]

### Short-term Improvements (Next Week)
1. [Improvement item]
2. [Improvement item]

### Long-term Enhancements (Next Sprint)
1. [Enhancement item]
2. [Enhancement item]

---

## 14. Testing Gaps

**Recommended Additional Testing:**
- [ ] Manual UI testing with backend running
- [ ] Integration tests with React Testing Library
- [ ] E2E tests with Playwright/Cypress
- [ ] Accessibility testing with axe-core
- [ ] Performance testing with Lighthouse
- [ ] Security testing (penetration testing)

---

## 15. Code Examples

### Example of Issue Found
**File:** `src/components/Example.tsx:45`

**Current Code:**
```typescript
// Problematic code snippet
```

**Recommended Fix:**
```typescript
// Fixed code snippet
```

**Explanation:** [Why this is better]

---

## 16. Conclusion

[Summary paragraph with overall assessment, confidence level in production readiness, and next steps]

**Production Readiness:** 🟢 READY | 🟡 READY WITH FIXES | 🔴 NOT READY

**Blockers:**
- [List any production blockers]

**Sign-off:** [Overall recommendation]

---

## Appendix A: File Inventory

[List all files analyzed with brief purpose description]

## Appendix B: API Endpoint Matrix

[Complete mapping of all API endpoints with implementation status]

## Appendix C: Test Coverage Metrics

[If test files exist, analyze coverage]
```

---

## Constraints & Guidelines

**DO:**
- ✅ Read all source files thoroughly using the Read tool
- ✅ Use Grep tool to search for patterns (error handling, security issues, etc.)
- ✅ Provide specific file paths and line numbers for all findings
- ✅ Include code snippets in the report
- ✅ Prioritize issues by severity (Critical > High > Medium > Low)
- ✅ Give actionable recommendations with example code
- ✅ Cross-reference findings with BACKEND_INTEGRATION.md
- ✅ Use markdown tables and formatting for readability
- ✅ Provide both problems AND compliments (what's done well)
- ✅ Use MCP tools if available for enhanced analysis

**DO NOT:**
- ❌ Skip reading files and make assumptions
- ❌ Provide vague findings without file references
- ❌ Mix up severity levels (critical means critical)
- ❌ Suggest refactors without explaining why
- ❌ Ignore accessibility concerns
- ❌ Overlook security issues
- ❌ Forget to check TypeScript strict mode compliance
- ❌ Miss error handling gaps

---

## Success Criteria

This testing prompt is successful if the output:
1. ✅ Contains specific, actionable findings with file:line references
2. ✅ Identifies all critical security and functionality issues
3. ✅ Provides code examples for complex issues
4. ✅ Prioritizes issues correctly by business impact
5. ✅ Includes at least 3 positive findings (what's done well)
6. ✅ Generates a professional report suitable for stakeholders
7. ✅ Takes 30-45 minutes to complete thoroughly
8. ✅ Results in a clear go/no-go production readiness decision

---

## Example Test Execution

```bash
# Step 1: Read this prompt
# Step 2: Read BACKEND_INTEGRATION.md
# Step 3: Scan all files in agents/admin-portal/src/
# Step 4: Analyze each component systematically
# Step 5: Compile findings into report format
# Step 6: Provide production readiness assessment
```

---

**Ready to begin? Start by reading the reference documentation, then systematically analyze each file category. Good luck!** 🚀
