#!/bin/bash

###############################################################################
# Multi-Portal E2E Test Runner
# Tasks 11.1 & 11.2: Security & Payment Flow Tests
###############################################################################

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
TEST_ENV=${TEST_ENV:-"staging"}
RUN_MODE=${RUN_MODE:-"all"}
HEADLESS=${HEADLESS:-"true"}
WORKERS=${WORKERS:-"1"}

# Banner
echo -e "${BLUE}"
echo "═══════════════════════════════════════════════════════════════════════"
echo "  Multi-Portal E2E Tests - Tasks 11.1 & 11.2"
echo "═══════════════════════════════════════════════════════════════════════"
echo -e "${NC}"

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --env)
      TEST_ENV="$2"
      shift 2
      ;;
    --mode)
      RUN_MODE="$2"
      shift 2
      ;;
    --headed)
      HEADLESS="false"
      shift
      ;;
    --ui)
      RUN_MODE="ui"
      shift
      ;;
    --debug)
      RUN_MODE="debug"
      shift
      ;;
    --workers)
      WORKERS="$2"
      shift 2
      ;;
    --help)
      echo "Usage: ./run-multi-portal-tests.sh [OPTIONS]"
      echo ""
      echo "Options:"
      echo "  --env ENV          Test environment (staging|production) [default: staging]"
      echo "  --mode MODE        Run mode (all|security|payment|ui|debug) [default: all]"
      echo "  --headed           Run in headed mode (see browser)"
      echo "  --ui               Run in UI mode (interactive)"
      echo "  --debug            Run in debug mode (verbose output)"
      echo "  --workers N        Number of parallel workers [default: 1]"
      echo "  --help             Show this help message"
      echo ""
      echo "Examples:"
      echo "  ./run-multi-portal-tests.sh --mode security"
      echo "  ./run-multi-portal-tests.sh --mode payment --headed"
      echo "  ./run-multi-portal-tests.sh --ui"
      echo "  ./run-multi-portal-tests.sh --env production --mode all"
      exit 0
      ;;
    *)
      echo -e "${RED}Unknown option: $1${NC}"
      echo "Use --help for usage information"
      exit 1
      ;;
  esac
done

# Set environment variables based on TEST_ENV
if [ "$TEST_ENV" = "staging" ]; then
  export PLAYER_PORTAL_URL=${PLAYER_PORTAL_URL:-"https://player.staging.nexusgames.xyz"}
  export ADMIN_PORTAL_URL=${ADMIN_PORTAL_URL:-"https://admin.staging.nexusgames.xyz"}
  export AFFILIATE_PORTAL_URL=${AFFILIATE_PORTAL_URL:-"https://affiliate.staging.nexusgames.xyz"}
  export API_GATEWAY_URL=${API_GATEWAY_URL:-"https://api.staging.nexusgames.xyz"}
elif [ "$TEST_ENV" = "production" ]; then
  export PLAYER_PORTAL_URL=${PLAYER_PORTAL_URL:-"https://player.nexusgames.xyz"}
  export ADMIN_PORTAL_URL=${ADMIN_PORTAL_URL:-"https://admin.nexusgames.xyz"}
  export AFFILIATE_PORTAL_URL=${AFFILIATE_PORTAL_URL:-"https://affiliate.mmmbet.xyz"}
  export API_GATEWAY_URL=${API_GATEWAY_URL:-"https://api.nexusgames.xyz"}
fi

# Display configuration
echo -e "${YELLOW}Configuration:${NC}"
echo "  Environment: $TEST_ENV"
echo "  Run Mode: $RUN_MODE"
echo "  Headless: $HEADLESS"
echo "  Workers: $WORKERS"
echo ""
echo -e "${YELLOW}Portal URLs:${NC}"
echo "  Player: $PLAYER_PORTAL_URL"
echo "  Admin: $ADMIN_PORTAL_URL"
echo "  Affiliate: $AFFILIATE_PORTAL_URL"
echo "  API Gateway: $API_GATEWAY_URL"
echo ""

# Check if Playwright is installed
if ! command -v npx &> /dev/null; then
    echo -e "${RED}Error: npx not found. Please install Node.js and npm${NC}"
    exit 1
fi

# Check if @playwright/test is installed
if ! npx playwright --version &> /dev/null; then
    echo -e "${YELLOW}Playwright not found. Installing...${NC}"
    npm install -D @playwright/test@^1.57.0
    npx playwright install --with-deps chromium
fi

# Build test command based on run mode
HEADLESS_FLAG=""
if [ "$HEADLESS" = "false" ]; then
  HEADLESS_FLAG="--headed"
fi

echo -e "${BLUE}Starting tests...${NC}\n"

case $RUN_MODE in
  security)
    echo -e "${GREEN}Running Multi-Portal Security Tests (Task 11.1)...${NC}"
    npx playwright test tests/e2e/multi-portal-security.test.ts \
      $HEADLESS_FLAG \
      --workers=$WORKERS \
      --reporter=list,html
    ;;

  payment)
    echo -e "${GREEN}Running Payment Flow Tests (Task 11.2)...${NC}"
    npx playwright test tests/e2e/payment-flow-full-cycle.test.ts \
      $HEADLESS_FLAG \
      --workers=$WORKERS \
      --reporter=list,html
    ;;

  ui)
    echo -e "${GREEN}Running tests in UI mode...${NC}"
    npx playwright test tests/e2e/multi-portal-security.test.ts tests/e2e/payment-flow-full-cycle.test.ts --ui
    ;;

  debug)
    echo -e "${GREEN}Running tests in debug mode...${NC}"
    npx playwright test tests/e2e/multi-portal-security.test.ts tests/e2e/payment-flow-full-cycle.test.ts \
      --headed \
      --debug \
      --workers=1
    ;;

  all)
    echo -e "${GREEN}Running All Multi-Portal Tests (Tasks 11.1 & 11.2)...${NC}"
    npx playwright test tests/e2e/multi-portal-security.test.ts tests/e2e/payment-flow-full-cycle.test.ts \
      $HEADLESS_FLAG \
      --workers=$WORKERS \
      --reporter=list,html
    ;;

  *)
    echo -e "${RED}Error: Invalid run mode: $RUN_MODE${NC}"
    echo "Valid modes: all, security, payment, ui, debug"
    exit 1
    ;;
esac

# Check exit code
if [ $? -eq 0 ]; then
  echo ""
  echo -e "${GREEN}✓ Tests completed successfully!${NC}"
  echo ""
  echo "View detailed report:"
  echo "  npx playwright show-report"
else
  echo ""
  echo -e "${RED}✗ Tests failed!${NC}"
  echo ""
  echo "View detailed report:"
  echo "  npx playwright show-report"
  exit 1
fi

# Generate summary
echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}  Test Execution Complete${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════${NC}"
echo ""

# Show report location
if [ -d "tests/e2e/reports" ]; then
  echo "Reports available at: tests/e2e/reports/"
  echo "Screenshots: tests/e2e/screenshots/"
  echo "Videos: tests/e2e/videos/"
fi

echo ""
