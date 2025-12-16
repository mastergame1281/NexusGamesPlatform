# Player Portal E2E Tests

Comprehensive Playwright E2E tests for the Player Portal, covering Games, Bonuses, and Responsible Gaming features.

## Test Files

### 1. player-portal-games.test.ts (13 tests)
Tests for game launching and management functionality:
- TC-GAME-01: Load game catalog (<2s performance requirement)
- TC-GAME-02: Browse game categories
- TC-GAME-03: Search games by name
- TC-GAME-04: Filter by provider and game type
- TC-GAME-05: Game details display
- TC-GAME-06: Favorite/bookmark games functionality
- TC-GAME-07: Launch slot game
- TC-GAME-08: Launch live game (Evolution)
- TC-GAME-09: Demo mode functionality
- TC-GAME-10: Game session timeout handling
- TC-GAME-11: Return to lobby from game
- TC-GAME-12: Game history display
- TC-GAME-13: Balance updates after game session

### 2. player-portal-bonuses.test.ts (13 tests)
Tests for bonuses and responsible gaming features:

**Bonus Tests (6 tests):**
- TC-BONUS-01: View available bonuses
- TC-BONUS-02: Bonus eligibility check
- TC-BONUS-03: Claim bonus
- TC-BONUS-04: View wagering progress
- TC-BONUS-05: Complete wagering
- TC-BONUS-06: Bonus expiration display

**Responsible Gaming Tests (7 tests):**
- TC-RG-07: Set deposit limits
- TC-RG-08: Deposit limit enforcement
- TC-RG-09: Set loss limits
- TC-RG-10: Set session limits
- TC-RG-11: Self-exclusion request
- TC-RG-12: Self-exclusion enforcement
- TC-RG-13: Reality check reminders

## Prerequisites

1. Node.js and npm installed
2. Playwright installed: `npm install`
3. Player portal deployed and accessible
4. Test account created with credentials

## Configuration

### Environment Variables

Create a `.env` file or set environment variables:

```bash
# Player Portal URL
PLAYER_PORTAL_URL=https://player.mmmbet.xyz

# Test Account Credentials
PLAYER_EMAIL=player-e2e@nexusgames.xyz
PLAYER_PASSWORD=PlayerE2eTest123
```

### Default Configuration

If environment variables are not set, tests use these defaults:
- URL: `https://player.mmmbet.xyz`
- Email: `player-e2e@nexusgames.xyz`
- Password: `PlayerE2eTest123`

## Running Tests

### Run All Player Portal Tests
```bash
npx playwright test tests/e2e/player-portal-*.test.ts
```

### Run Games Tests Only
```bash
npx playwright test tests/e2e/player-portal-games.test.ts
```

### Run Bonuses & RG Tests Only
```bash
npx playwright test tests/e2e/player-portal-bonuses.test.ts
```

### Run Specific Test
```bash
npx playwright test tests/e2e/player-portal-games.test.ts -g "TC-GAME-01"
```

### Run in Headed Mode (see browser)
```bash
npx playwright test tests/e2e/player-portal-games.test.ts --headed
```

### Run with Debug Mode
```bash
npx playwright test tests/e2e/player-portal-games.test.ts --debug
```

### Generate HTML Report
```bash
npx playwright show-report tests/e2e/reports
```

## Test Outputs

### Console Report
Each test suite generates a detailed console report with:
- Performance metrics (load times, response times)
- Test results summary (passed/failed/warnings)
- Balance tracking (for games tests)
- Bonus and limit tracking (for bonuses tests)
- Console errors encountered
- Network errors encountered

### Video Recordings
Failed tests automatically record videos to:
```
tests/e2e/videos/
```

### Screenshots
Failed tests automatically capture screenshots to:
```
tests/e2e/screenshots/
```

### HTML Report
Generated at:
```
tests/e2e/reports/index.html
```

## Performance Requirements

### Games Tests
- Catalog load time: < 2000ms (2 seconds)
- Game load time: < 5000ms (5 seconds)
- Search response time: < 1000ms (1 second)

### Bonuses Tests
- Page load time: < 3000ms (3 seconds)
- API response time: < 2000ms (2 seconds)

## Test Account Setup

The test account should have:
1. Active player account with verified email
2. Sufficient balance for game testing
3. No active self-exclusion
4. No existing deposit limits (tests will set them)
5. Access to bonus catalog
6. Game history with some entries

## API Dependencies

Tests interact with these backend APIs:

### Games:
- `GET /api/casino/catalog` - Game catalog
- `GET /api/casino/catalog/categories` - Game categories
- `POST /api/casino/launch` - Launch game
- `GET /api/casino/history` - Game history

### Bonuses:
- `GET /api/bonus/available` - Available bonuses
- `POST /api/bonus/claim` - Claim bonus
- `GET /api/bonus/player/:playerId` - Player bonuses
- `GET /api/bonus/wagering/:bonusId` - Wagering progress

### Responsible Gaming:
- `GET /api/responsible-gaming/limits/my-limits` - Get limits
- `POST /api/responsible-gaming/limits/my-limits` - Set limits
- `POST /api/self-exclusion/exclude` - Self-exclusion
- `GET /api/self-exclusion/status` - Exclusion status

## Troubleshooting

### Tests Timeout
- Increase timeout in test config: `timeout: 60000`
- Check network connectivity to player portal
- Verify backend services are running

### Login Fails
- Verify test account credentials
- Check if account is locked or suspended
- Ensure auth service is running

### Games Won't Launch
- Verify game aggregator integration is active
- Check if test account has sufficient balance
- Review game provider API status

### Limits Can't Be Set
- Check if account already has limits configured
- Verify responsible gaming service is running
- Check if cooling-off period is active

### Console/Network Errors
- Review error logs in test report
- Check browser console for JavaScript errors
- Verify API endpoints are accessible

## CI/CD Integration

### Azure Pipelines Example
```yaml
- task: Npm@1
  displayName: 'Install Playwright'
  inputs:
    command: 'install'

- script: npx playwright install chromium
  displayName: 'Install Browser'

- script: npx playwright test tests/e2e/player-portal-*.test.ts
  displayName: 'Run Player Portal E2E Tests'
  env:
    PLAYER_PORTAL_URL: $(PLAYER_PORTAL_URL)
    PLAYER_EMAIL: $(PLAYER_EMAIL)
    PLAYER_PASSWORD: $(PLAYER_PASSWORD)

- task: PublishTestResults@2
  displayName: 'Publish Test Results'
  inputs:
    testResultsFormat: 'JUnit'
    testResultsFiles: 'tests/e2e/reports/results.json'
```

## Best Practices

1. **Run tests in isolated environment** - Use test tenant/environment
2. **Clean up after tests** - Remove test limits, bonuses, etc.
3. **Monitor performance** - Track load times and set alerts
4. **Update selectors** - Keep test selectors in sync with UI changes
5. **Review warnings** - Investigate tests that show warnings
6. **Balance management** - Ensure test account has adequate balance
7. **Limit resets** - Reset limits between test runs if needed

## Support

For issues or questions:
- Check test output logs
- Review API documentation
- Contact QA team
- Check Playwright documentation: https://playwright.dev

## Future Enhancements

- Add visual regression testing
- Implement API mocking for faster tests
- Add performance profiling
- Create test data factory
- Add cross-browser testing (Firefox, Safari)
- Implement parallel test execution
- Add mobile viewport testing
