#!/bin/bash

###############################################################################
# Affiliate Portal - Commissions Page QA Test Execution Script
###############################################################################
#
# This script automates the setup and execution of QA tests for the
# Affiliate Portal commissions page at https://affiliate.mmmbet.xyz/commissions
#
# Usage:
#   ./run-qa-tests.sh [options]
#
# Options:
#   --headed        Run tests with browser visible
#   --debug         Run tests in debug mode
#   --report        Show test report after execution
#   --help          Show this help message
#
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Default options
HEADED=""
DEBUG=""
SHOW_REPORT=""

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --headed)
      HEADED="--headed"
      shift
      ;;
    --debug)
      DEBUG="--debug"
      shift
      ;;
    --report)
      SHOW_REPORT="true"
      shift
      ;;
    --help)
      echo "Usage: $0 [options]"
      echo ""
      echo "Options:"
      echo "  --headed        Run tests with browser visible"
      echo "  --debug         Run tests in debug mode"
      echo "  --report        Show test report after execution"
      echo "  --help          Show this help message"
      exit 0
      ;;
    *)
      echo -e "${RED}Unknown option: $1${NC}"
      exit 1
      ;;
  esac
done

###############################################################################
# Functions
###############################################################################

print_header() {
  echo -e "${BLUE}"
  echo "=========================================="
  echo "$1"
  echo "=========================================="
  echo -e "${NC}"
}

print_success() {
  echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
  echo -e "${RED}✗ $1${NC}"
}

print_warning() {
  echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
  echo -e "${BLUE}ℹ $1${NC}"
}

###############################################################################
# Pre-flight Checks
###############################################################################

print_header "Affiliate Portal QA Tests - Pre-flight Checks"

# Check Node.js
print_info "Checking Node.js installation..."
if command -v node &> /dev/null; then
  NODE_VERSION=$(node --version)
  print_success "Node.js $NODE_VERSION installed"
else
  print_error "Node.js is not installed"
  print_info "Please install Node.js from https://nodejs.org/"
  exit 1
fi

# Check npm
print_info "Checking npm installation..."
if command -v npm &> /dev/null; then
  NPM_VERSION=$(npm --version)
  print_success "npm $NPM_VERSION installed"
else
  print_error "npm is not installed"
  exit 1
fi

# Change to script directory
cd "$SCRIPT_DIR"

# Check if package.json exists
if [ ! -f "package-qa.json" ]; then
  print_error "package-qa.json not found in $SCRIPT_DIR"
  exit 1
fi

###############################################################################
# Install Dependencies
###############################################################################

print_header "Installing Dependencies"

# Check if node_modules exists
if [ ! -d "node_modules" ] || [ ! -d "node_modules/@playwright" ]; then
  print_info "Installing Playwright and dependencies..."
  npm install --package-lock-only --prefix "$SCRIPT_DIR" @playwright/test@latest @types/node@latest typescript@latest

  if [ $? -eq 0 ]; then
    print_success "Dependencies installed successfully"
  else
    print_error "Failed to install dependencies"
    exit 1
  fi
else
  print_success "Dependencies already installed"
fi

# Install Playwright browsers
print_info "Checking Playwright browsers..."
if ! npx playwright --version &> /dev/null; then
  print_info "Installing Playwright browsers..."
  npx playwright install chromium

  if [ $? -eq 0 ]; then
    print_success "Playwright browsers installed"
  else
    print_error "Failed to install Playwright browsers"
    exit 1
  fi
else
  print_success "Playwright browsers already installed"
fi

###############################################################################
# Verify Test Files
###############################################################################

print_header "Verifying Test Files"

# Check test spec file
if [ -f "qa-commissions-page.spec.ts" ]; then
  print_success "Test spec file found: qa-commissions-page.spec.ts"
else
  print_error "Test spec file not found: qa-commissions-page.spec.ts"
  exit 1
fi

# Check Playwright config
if [ -f "playwright.config.ts" ]; then
  print_success "Playwright config found: playwright.config.ts"
else
  print_warning "Playwright config not found, using defaults"
fi

###############################################################################
# Network Connectivity Check
###############################################################################

print_header "Network Connectivity Check"

print_info "Checking connectivity to affiliate.mmmbet.xyz..."
if curl -s --head --request GET https://affiliate.mmmbet.xyz | grep "200\|301\|302" > /dev/null; then
  print_success "Affiliate portal is reachable"
else
  print_warning "Could not reach affiliate.mmmbet.xyz"
  print_warning "Tests may fail if the site is down"
  read -p "Continue anyway? (y/n) " -n 1 -r
  echo
  if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    exit 1
  fi
fi

###############################################################################
# Test Execution
###############################################################################

print_header "Running QA Tests"

print_info "Test URL: https://affiliate.mmmbet.xyz/commissions"
print_info "Test Credentials: e2e-test@nexusgames.xyz"
print_info "Browser: Chromium"
echo ""

# Build test command
TEST_CMD="npx playwright test qa-commissions-page.spec.ts"

if [ -n "$HEADED" ]; then
  TEST_CMD="$TEST_CMD $HEADED"
  print_info "Running in HEADED mode (browser visible)"
fi

if [ -n "$DEBUG" ]; then
  TEST_CMD="$TEST_CMD $DEBUG"
  print_info "Running in DEBUG mode"
fi

# Run tests
print_info "Executing tests..."
echo ""

if eval "$TEST_CMD"; then
  print_success "Tests completed successfully!"
  TEST_STATUS=0
else
  print_warning "Some tests may have failed. Check the report for details."
  TEST_STATUS=1
fi

###############################################################################
# Test Results
###############################################################################

print_header "Test Results"

# Check for test results
if [ -f "test-results.json" ]; then
  print_success "Test results saved: test-results.json"
fi

# Check for HTML report
if [ -d "playwright-report" ]; then
  print_success "HTML report generated: playwright-report/index.html"

  if [ -n "$SHOW_REPORT" ]; then
    print_info "Opening test report in browser..."
    npx playwright show-report
  else
    print_info "To view the report, run: npx playwright show-report"
  fi
fi

# Check for screenshots
if [ -d "test-results" ]; then
  SCREENSHOT_COUNT=$(find test-results -name "*.png" | wc -l)
  if [ "$SCREENSHOT_COUNT" -gt 0 ]; then
    print_info "Screenshots captured: $SCREENSHOT_COUNT"
    print_info "Location: test-results/"
  fi
fi

###############################################################################
# Summary
###############################################################################

print_header "Test Execution Summary"

echo "Test Environment:"
echo "  - URL: https://affiliate.mmmbet.xyz/commissions"
echo "  - Browser: Chromium (Desktop)"
echo "  - Test Suite: Commissions Page QA"
echo ""
echo "Test Coverage:"
echo "  ✓ Page load performance"
echo "  ✓ Commissions list display"
echo "  ✓ Data validation"
echo "  ✓ Pagination controls"
echo "  ✓ Filter functionality"
echo "  ✓ Search functionality"
echo "  ✓ Column sorting"
echo "  ✓ Export functionality"
echo "  ✓ Console error detection"
echo "  ✓ Performance metrics"
echo ""

if [ $TEST_STATUS -eq 0 ]; then
  print_success "All tests completed!"
else
  print_warning "Tests completed with warnings/failures"
fi

echo ""
print_info "Next Steps:"
echo "  1. Review the HTML report: npx playwright show-report"
echo "  2. Check test-results.json for detailed results"
echo "  3. Update QA_COMMISSIONS_PAGE_TEST_RESULTS.md with findings"
echo "  4. Report any issues to the development team"
echo ""

exit $TEST_STATUS
