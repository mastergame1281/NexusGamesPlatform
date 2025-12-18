# PLAYER PORTAL FRONTEND TEAM TESTING CONSOLE
**Team:** Player Portal Frontend Engineers (2-3 engineers)
**Duration:** Weeks 1-3 (Tasks 9.1-9.4)
**Portal URL:** https://player.staging.nexusgames.xyz
**Testing Tools:** Chrome DevTools MCP, Playwright, TypeScript
**Reference Documents:**
- `COMPREHENSIVE_PLATFORM_OVERVIEW.md` (Section 2.10-2.14: Player Portal)
- `MASTER_TESTING_PLAN.md` (Tasks 9.1-9.4)

---

## YOUR MISSION

Test the **Player Portal** to ensure:
- ✅ User registration and KYC workflow (Tier 1 → Tier 3)
- ✅ Email verification and two-factor authentication
- ✅ Wallet management (deposits, withdrawals, balance)
- ✅ Multi-provider payment processing (Stripe, PayPal)
- ✅ Game catalog browsing and game launching
- ✅ Bonus claiming and wagering tracking
- ✅ Responsible gaming limits and self-exclusion
- ✅ Real-time balance synchronization across sessions

---

## TESTING STACK

**Tools:**
- **Chrome DevTools MCP** - Browser automation, DOM inspection, network monitoring
- **Playwright** - E2E test framework for multi-browser testing
- **TypeScript** - Test code language
- **Test Data Factory** - Generate test players, bonuses, payments

**Advantages:**
- Real browser environment for accurate testing
- Full network request/response inspection
- LocalStorage/SessionStorage manipulation for auth tokens
- Screenshots and video recording on test failures
- Real-time balance updates verification
- Payment gateway test mode testing (Stripe/PayPal sandboxes)
- Email verification testing (use test email service)

---

## TASK 9.1: Player Portal - Registration & KYC

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 9.1: Player Portal Registration & KYC

CONTEXT:
- Portal: https://player.staging.nexusgames.xyz
- Reference: MASTER_TESTING_PLAN.md (Task 9.1) + COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2.10-2.12)
- Test Framework: Playwright + TypeScript
- Test Browser: Chrome via Chrome DevTools MCP

YOUR TASKS:
1. Create test file: tests/e2e/player-portal-registration.test.ts
2. Implement 10 test cases for registration flow:
   a) Register new player (email, password, basic info)
   b) Email verification link reception and clicking
   c) Account activation after email verification
   d) Optional responsible gaming limits setup
   e) Upload KYC documents (ID, proof of address)
   f) Document verification status tracking
   g) KYC tier progression (Tier 1 → Tier 2 → Tier 3)
   h) KYC rejection with reason display
   i) Resubmit documents after rejection
   j) Two-factor authentication (2FA) setup and verification

3. Verify success criteria:
   - All 10 test cases pass
   - Registration completes in <2 minutes
   - Email verification arrives <1 minute
   - KYC submission <5 minutes
   - Document status updates in real-time
   - Player cannot play before email verification
   - Account locks after failed MFA attempts

4. Test data requirements:
   - Use test email service (Mailhog or similar) for email verification
   - Generate unique emails per test run (timestamp-based)
   - Test with valid/invalid document uploads
   - Verify KYC rejection reasons

5. Browser automation specifics:
   - Use Chrome DevTools MCP for network monitoring
   - Capture form submission requests
   - Verify API responses from Backend Auth Service
   - Monitor real-time KYC status updates

CODE STRUCTURE:
- Use Playwright page fixtures
- Implement page object models for registration pages
- Use data-testid attributes for element selection
- Implement retry logic for email verification (max 30 attempts, 2s between attempts)

VERIFICATION:
- Run tests in headless and headed mode
- Verify no console errors/warnings
- Take screenshots on test failures
- Generate test report with pass/fail status

DELIVERABLE:
- Complete test file with all 10 test cases passing
- Test execution report showing 100% pass rate
- Code review ready (clean, well-commented code)
```

**Success Criteria:**
- ✅ All 10 test cases pass (100% pass rate)
- ✅ Registration workflow <2 minutes
- ✅ Email verification working via test inbox
- ✅ KYC document upload/verification functional
- ✅ 2FA setup and validation working
- ✅ No console errors or deprecation warnings

**Test File Location:** `tests/e2e/player-portal-registration.test.ts`

---

## TASK 9.2: Player Portal - Wallet & Payments

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 9.2: Player Portal Wallet & Payments

CONTEXT:
- Portal: https://player.staging.nexusgames.xyz
- Reference: MASTER_TESTING_PLAN.md (Task 9.2) + COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2.11-2.13)
- Test Framework: Playwright + TypeScript
- Payment Gateways: Stripe (test mode), PayPal (sandbox)
- Prerequisite: Task 2.1 (Payment Processing) must be completed

YOUR TASKS:
1. Create test file: tests/e2e/player-portal-payments.test.ts
2. Implement 13 test cases for payment flow:
   a) Display wallet balance (verify accuracy against backend)
   b) Deposit flow with Stripe (test card: 4242 4242 4242 4242)
   c) Deposit flow with PayPal (use sandbox account)
   d) Deposit fee preview (verify calculation accuracy)
   e) Deposit confirmation and immediate balance update
   f) Transaction history display and accuracy
   g) Withdrawal request form submission
   h) Withdrawal approval workflow (3-tier: Requested → Processing → Completed)
   i) Withdrawal fee calculation verification
   j) Multi-currency deposit/withdrawal support
   k) Deposit limit enforcement (daily/weekly/monthly)
   l) Withdrawal limit enforcement
   m) Payment method management (save/delete/use cards)

3. Verify success criteria:
   - All 13 test cases pass
   - Deposit confirmation <30 seconds
   - Withdrawal queued for processing
   - Balance updates immediately after deposit (real-time)
   - Fee calculations 100% accurate
   - Limits enforced (impossible to exceed limits)
   - Transaction history complete and accurate
   - No card data displayed (PCI DSS compliance)

4. Test data requirements:
   - Test Stripe cards (4242, 4000 0000 0000 0002 for decline test)
   - PayPal sandbox credentials
   - Multiple player accounts with different balance levels
   - Test currencies (USD, EUR, GBP at minimum)

5. Backend integration specifics:
   - Verify API calls to Money Matrix service
   - Monitor payment gateway webhooks
   - Check transaction logging in backend
   - Validate balance synchronization

6. Browser automation specifics:
   - Use Chrome DevTools MCP for network interception
   - Capture payment gateway API requests
   - Monitor real-time balance updates via WebSocket/polling
   - Verify secure iframe loading for payment forms

CODE STRUCTURE:
- Implement page object models for wallet/payment pages
- Create helper functions for Stripe/PayPal test card interactions
- Use data-testid attributes for element selection
- Implement retry logic for balance confirmation (max 10 attempts, 1s between)

VERIFICATION:
- Run tests in headless and headed mode
- Test on Chrome and Firefox for compatibility
- Verify no PCI DSS violations (no card logging)
- Capture payment flow videos on failures
- Generate transaction verification report

DELIVERABLE:
- Complete test file with all 13 test cases passing
- Payment flow verification report
- Balance accuracy confirmation
- Code review ready (clean, documented code)
```

**Success Criteria:**
- ✅ All 13 test cases pass (100% pass rate)
- ✅ Deposits complete in <30 seconds
- ✅ Balance updates in real-time (verified via polling)
- ✅ Fee calculations 100% accurate
- ✅ Withdrawal limits enforced
- ✅ Transaction history accurate
- ✅ No PCI DSS violations

**Test File Location:** `tests/e2e/player-portal-payments.test.ts`

**Prerequisite:** Task 2.1 (Payment Processing Backend) must be completed and verified

---

## TASK 9.3: Player Portal - Game Launching

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 9.3: Player Portal Game Launching

CONTEXT:
- Portal: https://player.staging.nexusgames.xyz
- Reference: MASTER_TESTING_PLAN.md (Task 9.3) + COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2.14)
- Test Framework: Playwright + TypeScript
- Game Providers: GSC (slots), Evolution (live games)
- Prerequisite: Task 5.1 (Game Launching) must be completed

YOUR TASKS:
1. Create test file: tests/e2e/player-portal-games.test.ts
2. Implement 13 test cases for game catalog and launching:
   a) Load game catalog (<2 seconds response time)
   b) Browse game categories (slots, table games, live games)
   c) Search games by name (search <2s)
   d) Filter games by provider (GSC, Evolution, etc.)
   e) Filter games by type (slots, live, table)
   f) Game details display (RTP%, volatility, provider info)
   g) Favorite/bookmark games functionality
   h) Launch game - slots (test with demo balance)
   i) Launch live game - Evolution (require real balance)
   j) Demo mode (play for fun without wagering)
   k) Game session timeout (auto-close after 30min inactivity)
   l) Return to lobby from game (graceful exit)
   m) Game history display (recent plays with amounts)

3. Verify success criteria:
   - All 13 test cases pass
   - Game catalog loads <2 seconds
   - Game launch <5 seconds
   - Seamless wallet balance sync (verified via API)
   - Game history accurate (amounts, timestamps)
   - No game launch failures
   - Demo games don't affect real balance
   - Sessions properly close on timeout

4. Test data requirements:
   - Multiple test players (demo-only, real-balance)
   - Game catalog with 50+ games
   - Test GSC game IDs and Evolution session codes
   - Demo wallet vs real wallet separation

5. Game provider integration specifics:
   - Verify GSC seamless wallet authentication
   - Check Evolution session token generation
   - Monitor wallet balance updates after game session
   - Validate game history logging
   - Test session timeout mechanisms

6. Browser automation specifics:
   - Use Chrome DevTools MCP for network monitoring
   - Monitor iFrame communication (game provider launchers)
   - Verify balance synchronization via WebSocket/polling
   - Track game session lifecycle (init → play → close)
   - Capture game provider API calls

CODE STRUCTURE:
- Implement page object models for game catalog and launcher
- Create helper functions for game provider iframe interactions
- Use data-testid attributes for game card selection
- Implement wait logic for balance updates (max 5 attempts, 1s between)
- Add function to wait for game iframe to load

VERIFICATION:
- Run tests in headless mode
- Verify game history accuracy against backend
- Check wallet balance consistency
- Monitor network requests to game providers
- Generate game launching report with timings

DELIVERABLE:
- Complete test file with all 13 test cases passing
- Game catalog load time report
- Game launching performance metrics
- Code review ready (clean, documented code)
```

**Success Criteria:**
- ✅ All 13 test cases pass (100% pass rate)
- ✅ Game catalog loads in <2 seconds
- ✅ Game launches in <5 seconds
- ✅ Wallet balance syncs seamlessly
- ✅ Game history accurate
- ✅ No launch failures (Evolution sync verified)
- ✅ Demo mode doesn't affect balance
- ✅ Session timeout working

**Test File Location:** `tests/e2e/player-portal-games.test.ts`

**Prerequisite:** Task 5.1 (Game Launching) must be completed

---

## TASK 9.4: Player Portal - Bonuses & Responsible Gaming

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 9.4: Player Portal Bonuses & Responsible Gaming

CONTEXT:
- Portal: https://player.staging.nexusgames.xyz
- Reference: MASTER_TESTING_PLAN.md (Task 9.4) + COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2.11-2.14)
- Test Framework: Playwright + TypeScript
- Prerequisites: Task 3.1 (Bonus System) + Task 4.1 (Responsible Gaming)

YOUR TASKS:
1. Create test file: tests/e2e/player-portal-bonuses.test.ts
2. Implement 13 test cases for bonus and responsible gaming:
   a) View available bonuses (list and details)
   b) Check bonus eligibility (requirements and conditions)
   c) Claim bonus (automatic balance update)
   d) View claimed bonuses with wagering progress bar
   e) Complete wagering and claim bonus balance
   f) Handle bonus expiration (auto-removal and notification)
   g) Set deposit limit (daily/weekly/monthly)
   h) Enforce deposit limit (reject over-limit deposits)
   i) Set loss limit (max amount can lose)
   j) Set session duration limit (max play time)
   k) Request self-exclusion
   l) Verify self-exclusion enforcement (prevent login)
   m) View reality check reminders at intervals

3. Verify success criteria:
   - All 13 test cases pass
   - Bonus claiming instant (balance updated immediately)
   - Wagering progress updates in real-time (on each bet)
   - Limits enforced 100% (zero bypass possible)
   - Self-exclusion prevents login
   - Balance correctly reflects bonus allocation
   - Reality checks display at correct intervals (1h, 3h, 8h)
   - No games playable when limits exceeded

4. Test data requirements:
   - Multiple bonus templates (welcome, reload, seasonal)
   - Bonuses with different wagering requirements (1x, 3x, 5x)
   - Test players with different limit levels
   - Game history for wagering calculation

5. Bonus system specifics:
   - Verify bonus eligibility logic (min deposit, account age)
   - Monitor wagering progress calculation
   - Check bonus expiration handling
   - Validate balance deduction on self-exclusion
   - Test limit enforcement on payment service

6. Browser automation specifics:
   - Use Chrome DevTools MCP for real-time updates
   - Monitor bonus balance updates via API
   - Track wagering progress changes
   - Verify limit enforcement on deposit attempts
   - Capture self-exclusion flow

CODE STRUCTURE:
- Implement page object models for bonus and settings pages
- Create helper for bonus claiming with validation
- Create helper for limit setting with verification
- Use data-testid attributes for bonus/limit elements
- Implement wait logic for real-time updates (max 5 attempts, 1s between)

VERIFICATION:
- Run tests in headless and headed mode
- Verify bonus allocation accuracy
- Check wagering calculation correctness
- Test limit enforcement comprehensively
- Monitor reality check timing
- Generate bonus/limits report

DELIVERABLE:
- Complete test file with all 13 test cases passing
- Bonus system verification report
- Responsible gaming limits enforcement confirmation
- Code review ready (clean, documented code)
```

**Success Criteria:**
- ✅ All 13 test cases pass (100% pass rate)
- ✅ Bonus claiming instant (real-time balance update)
- ✅ Wagering progress accurate and real-time
- ✅ Limits enforced 100% (impossible to bypass)
- ✅ Self-exclusion prevents login
- ✅ Reality checks display at correct intervals
- ✅ No games playable when limits exceeded
- ✅ Balance allocation correct

**Test File Location:** `tests/e2e/player-portal-bonuses.test.ts`

**Prerequisites:** Task 3.1 (Bonus System) + Task 4.1 (Responsible Gaming)

---

## EXECUTION WORKFLOW

### Phase Breakdown (Weeks 1-3)

**Week 1:**
- Days 1-2: Setup Playwright environment + Chrome DevTools MCP integration
- Days 3-5: Implement Task 9.1 (Registration & KYC)
- Code review checkpoint

**Week 2:**
- Days 1-3: Implement Task 9.2 (Wallet & Payments)
- Days 4-5: Implement Task 9.3 (Game Launching)
- Code review checkpoint

**Week 3:**
- Days 1-3: Implement Task 9.4 (Bonuses & Responsible Gaming)
- Days 4-5: Integration testing + bug fixes
- Final code review and sign-off

### Parallel Testing (Week 3+)
- Once Player Portal tests are complete, pair with Admin Portal team for cross-portal integration testing (Task 11)
- Coordinate with Backend team on API contract verification
- Participate in full-system integration testing

---

## TESTING TOOLS & RESOURCES

**Chrome DevTools MCP Setup:**
```typescript
import { chromium } from 'playwright';

const browser = await chromium.connect({
  wsEndpoint: 'ws://localhost:3000' // Chrome DevTools Protocol endpoint
});

const page = await browser.newPage();
await page.goto('https://player.staging.nexusgames.xyz');

// Network monitoring
page.on('response', response => {
  console.log(`${response.request().method()} ${response.url()}`);
});

// DOM inspection
const element = await page.$('[data-testid="register-button"]');
await element.click();
```

**Test Email Service Integration:**
```typescript
import { MailosaurClient } from 'mailosaur';

const mailosaur = new MailosaurClient('API_KEY');
const email = await mailosaur.messages.get(
  'INBOX_ID',
  { sentTo: 'test@example.com' }
);
```

**Stripe Test Cards:**
- Success: `4242 4242 4242 4242`
- Decline: `4000 0000 0000 0002`
- Auth Required: `4000 0025 0000 3155`

**Test Data Factory:**
```typescript
export function generateTestPlayer() {
  return {
    email: `player_${Date.now()}@test.com`,
    password: 'SecurePass123!',
    firstName: 'Test',
    lastName: 'Player'
  };
}
```

---

## COMMUNICATION & SUPPORT

**Daily Standup:** 10:00 AM UTC (Slack: #player-portal-testing)
**Code Review:** Pull requests to `dev` branch with `[PLAYER-PORTAL]` prefix
**Issues/Blockers:** Create GitHub issues with label `player-portal-frontend`
**Reference Docs:** `/docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md` (Section 2.10-2.14)
**Backend API Docs:** `/docs/BACKEND_TEAM_CONSOLE.md` (Money Matrix, Game Launching services)

---

## SUCCESS METRICS

| Metric | Target | Verification |
|--------|--------|---------------|
| Test Pass Rate | 100% | GitHub Actions CI/CD |
| Code Coverage | >80% | Coverage report |
| Registration Speed | <2 min | Test metrics |
| Deposit Speed | <30s | Test metrics |
| Game Launch Speed | <5s | Test metrics |
| Real-time Updates | <1s | Network monitoring |
| Bonus Accuracy | 100% | Balance verification |
| Limit Enforcement | 100% | Edge case testing |

---

## NEXT STEPS

1. **Setup Phase (Day 1):**
   - Clone repository and install dependencies
   - Configure Playwright for Chrome DevTools MCP
   - Setup test email service (Mailosaur/Mailhog)
   - Configure Stripe/PayPal test credentials

2. **Task 9.1 (Days 2-5):**
   - Dispatch subagent for registration & KYC tests
   - Monitor subagent implementation
   - Code review when complete
   - Deploy tests to CI/CD

3. **Task 9.2 & 9.3 (Week 2):**
   - Dispatch subagents for payment and game launching tests
   - Parallel implementation with Task 9.1 verification

4. **Task 9.4 (Week 3):**
   - Dispatch subagent for bonus & responsible gaming tests
   - Integration testing across all player portal features

5. **Task 11 (Week 3-4):**
   - Cross-portal security testing with Admin Portal team
   - Multi-tenant isolation verification

Good luck! Your player portal testing is critical for platform stability and user experience.
