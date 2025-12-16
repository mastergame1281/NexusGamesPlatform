#!/bin/bash

###############################################################################
# Player Portal E2E Test Execution Script
#
# This script runs E2E tests for Player Portal (Tasks 9.1 & 9.2)
#
# Usage:
#   ./run-player-portal-tests.sh [options]
#
# Options:
#   --registration    Run only registration & KYC tests (Task 9.1)
#   --payments        Run only wallet & payments tests (Task 9.2)
#   --all             Run all player portal tests (default)
#   --headed          Run tests in headed mode (visible browser)
#   --debug           Run tests with Playwright inspector
#   --report          Open HTML report after tests
#
# Examples:
#   ./run-player-portal-tests.sh --registration
#   ./run-player-portal-tests.sh --payments --headed
#   ./run-player-portal-tests.sh --all --report
###############################################################################

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default options
TEST_TYPE="all"
HEADED=""
DEBUG=""
OPEN_REPORT=""

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --registration)
      TEST_TYPE="registration"
      shift
      ;;
    --payments)
      TEST_TYPE="payments"
      shift
      ;;
    --all)
      TEST_TYPE="all"
      shift
      ;;
    --headed)
      HEADED="--headed"
      shift
      ;;
    --debug)
      DEBUG="--debug"
      shift
      ;;
    --report)
      OPEN_REPORT="true"
      shift
      ;;
    *)
      echo -e "${RED}Unknown option: $1${NC}"
      exit 1
      ;;
  esac
done

echo -e "${BLUE}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║     Player Portal E2E Tests - Task 9.1 & 9.2                ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Check prerequisites
echo -e "${YELLOW}Checking prerequisites...${NC}"

if ! command -v npx &> /dev/null; then
    echo -e "${RED}Error: npx not found. Please install Node.js and npm.${NC}"
    exit 1
fi

if ! command -v playwright &> /dev/null; then
    echo -e "${YELLOW}Playwright not found. Installing Playwright...${NC}"
    npm install --save-dev @playwright/test
    npx playwright install chromium
fi

echo -e "${GREEN}✓ Prerequisites check passed${NC}"
echo ""

# Set environment variables
export PLAYER_PORTAL_URL="${PLAYER_PORTAL_URL:-https://player.staging.nexusgames.xyz}"
export API_BASE_URL="${API_BASE_URL:-https://api.staging.nexusgames.xyz}"
export MAIL_SERVICE_URL="${MAIL_SERVICE_URL:-http://localhost:8025}"

echo -e "${BLUE}Configuration:${NC}"
echo -e "  Player Portal URL: ${PLAYER_PORTAL_URL}"
echo -e "  API Base URL: ${API_BASE_URL}"
echo -e "  Mail Service URL: ${MAIL_SERVICE_URL}"
echo ""

# Create necessary directories
mkdir -p tests/e2e/screenshots
mkdir -p tests/e2e/reports/player-portal
mkdir -p tests/e2e/test-results/player-portal
mkdir -p tests/fixtures

# Check for test fixture files
echo -e "${YELLOW}Checking test fixtures...${NC}"

FIXTURES_EXIST=true
if [ ! -f "tests/fixtures/test-id-card.jpg" ]; then
    echo -e "${RED}⚠ Warning: tests/fixtures/test-id-card.jpg not found${NC}"
    FIXTURES_EXIST=false
fi

if [ ! -f "tests/fixtures/test-utility-bill.pdf" ]; then
    echo -e "${RED}⚠ Warning: tests/fixtures/test-utility-bill.pdf not found${NC}"
    FIXTURES_EXIST=false
fi

if [ "$FIXTURES_EXIST" = false ]; then
    echo -e "${YELLOW}Some test fixtures are missing. KYC document upload tests may fail.${NC}"
    echo -e "${YELLOW}See tests/fixtures/README.md for instructions on creating test documents.${NC}"
    echo ""
fi

# Run tests based on TEST_TYPE
START_TIME=$(date +%s)

case $TEST_TYPE in
  registration)
    echo -e "${GREEN}Running Registration & KYC tests (Task 9.1)...${NC}"
    echo ""
    npx playwright test player-portal-registration.test.ts \
      --config=playwright.config.player-portal.js \
      $HEADED $DEBUG
    ;;
  payments)
    echo -e "${GREEN}Running Wallet & Payments tests (Task 9.2)...${NC}"
    echo ""
    npx playwright test player-portal-payments.test.ts \
      --config=playwright.config.player-portal.js \
      $HEADED $DEBUG
    ;;
  all)
    echo -e "${GREEN}Running all Player Portal tests (Tasks 9.1 & 9.2)...${NC}"
    echo ""
    npx playwright test player-portal-*.test.ts \
      --config=playwright.config.player-portal.js \
      $HEADED $DEBUG
    ;;
esac

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""
echo -e "${BLUE}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║                     Test Execution Summary                   ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "Total execution time: ${DURATION} seconds"
echo ""

# Open HTML report if requested
if [ "$OPEN_REPORT" = "true" ]; then
    echo -e "${GREEN}Opening HTML report...${NC}"
    npx playwright show-report tests/e2e/reports/player-portal
fi

echo ""
echo -e "${GREEN}✓ Test execution completed${NC}"
echo ""
echo -e "View reports at:"
echo -e "  HTML: tests/e2e/reports/player-portal/index.html"
echo -e "  JSON: tests/e2e/reports/player-portal/results.json"
echo -e "  JUnit: tests/e2e/reports/player-portal/junit.xml"
echo ""

exit 0
