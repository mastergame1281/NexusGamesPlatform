@echo off
REM ###############################################################################
REM Affiliate Portal - Commissions Page QA Test Execution Script (Windows)
REM ###############################################################################
REM
REM This script automates the setup and execution of QA tests for the
REM Affiliate Portal commissions page at https://affiliate.mmmbet.xyz/commissions
REM
REM Usage:
REM   run-qa-tests.bat [options]
REM
REM Options:
REM   headed        Run tests with browser visible
REM   debug         Run tests in debug mode
REM   report        Show test report after execution
REM   help          Show this help message
REM
REM ###############################################################################

setlocal enabledelayedexpansion

REM Colors (for Windows 10+)
set "GREEN=[92m"
set "RED=[91m"
set "YELLOW=[93m"
set "BLUE=[94m"
set "NC=[0m"

REM Default options
set "HEADED="
set "DEBUG="
set "SHOW_REPORT="

REM Parse command line arguments
:parse_args
if "%~1"=="" goto :end_parse_args
if /i "%~1"=="headed" (
    set "HEADED=--headed"
    shift
    goto :parse_args
)
if /i "%~1"=="debug" (
    set "DEBUG=--debug"
    shift
    goto :parse_args
)
if /i "%~1"=="report" (
    set "SHOW_REPORT=true"
    shift
    goto :parse_args
)
if /i "%~1"=="help" (
    echo Usage: run-qa-tests.bat [options]
    echo.
    echo Options:
    echo   headed        Run tests with browser visible
    echo   debug         Run tests in debug mode
    echo   report        Show test report after execution
    echo   help          Show this help message
    exit /b 0
)
echo Unknown option: %~1
exit /b 1
:end_parse_args

echo.
echo ==========================================
echo Affiliate Portal QA Tests - Pre-flight Checks
echo ==========================================
echo.

REM Check Node.js
echo Checking Node.js installation...
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo %RED%X Node.js is not installed%NC%
    echo Please install Node.js from https://nodejs.org/
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
echo %GREEN%✓ Node.js %NODE_VERSION% installed%NC%

REM Check npm
echo Checking npm installation...
where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo %RED%X npm is not installed%NC%
    exit /b 1
)
for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i
echo %GREEN%✓ npm %NPM_VERSION% installed%NC%

echo.
echo ==========================================
echo Installing Dependencies
echo ==========================================
echo.

REM Check if node_modules exists
if not exist "node_modules\@playwright" (
    echo Installing Playwright and dependencies...
    call npm install --no-save @playwright/test@latest @types/node@latest typescript@latest
    if !ERRORLEVEL! neq 0 (
        echo %RED%X Failed to install dependencies%NC%
        exit /b 1
    )
    echo %GREEN%✓ Dependencies installed successfully%NC%
) else (
    echo %GREEN%✓ Dependencies already installed%NC%
)

REM Install Playwright browsers
echo Checking Playwright browsers...
call npx playwright --version >nul 2>&1
if !ERRORLEVEL! neq 0 (
    echo Installing Playwright browsers...
    call npx playwright install chromium
    if !ERRORLEVEL! neq 0 (
        echo %RED%X Failed to install Playwright browsers%NC%
        exit /b 1
    )
    echo %GREEN%✓ Playwright browsers installed%NC%
) else (
    echo %GREEN%✓ Playwright browsers already installed%NC%
)

echo.
echo ==========================================
echo Verifying Test Files
echo ==========================================
echo.

REM Check test spec file
if exist "qa-commissions-page.spec.ts" (
    echo %GREEN%✓ Test spec file found: qa-commissions-page.spec.ts%NC%
) else (
    echo %RED%X Test spec file not found: qa-commissions-page.spec.ts%NC%
    exit /b 1
)

REM Check Playwright config
if exist "playwright.config.ts" (
    echo %GREEN%✓ Playwright config found: playwright.config.ts%NC%
) else (
    echo %YELLOW%⚠ Playwright config not found, using defaults%NC%
)

echo.
echo ==========================================
echo Network Connectivity Check
echo ==========================================
echo.

echo Checking connectivity to affiliate.mmmbet.xyz...
curl -s --head --request GET https://affiliate.mmmbet.xyz | findstr /C:"200" /C:"301" /C:"302" >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo %GREEN%✓ Affiliate portal is reachable%NC%
) else (
    echo %YELLOW%⚠ Could not reach affiliate.mmmbet.xyz%NC%
    echo Tests may fail if the site is down
    set /p CONTINUE="Continue anyway? (y/n): "
    if /i not "!CONTINUE!"=="y" exit /b 1
)

echo.
echo ==========================================
echo Running QA Tests
echo ==========================================
echo.

echo Test URL: https://affiliate.mmmbet.xyz/commissions
echo Test Credentials: e2e-test@nexusgames.xyz
echo Browser: Chromium
echo.

REM Build test command
set "TEST_CMD=npx playwright test qa-commissions-page.spec.ts"

if defined HEADED (
    set "TEST_CMD=!TEST_CMD! !HEADED!"
    echo Running in HEADED mode ^(browser visible^)
)

if defined DEBUG (
    set "TEST_CMD=!TEST_CMD! !DEBUG!"
    echo Running in DEBUG mode
)

echo Executing tests...
echo.

REM Run tests
call !TEST_CMD!
set TEST_STATUS=!ERRORLEVEL!

if !TEST_STATUS! equ 0 (
    echo.
    echo %GREEN%✓ Tests completed successfully!%NC%
) else (
    echo.
    echo %YELLOW%⚠ Some tests may have failed. Check the report for details.%NC%
)

echo.
echo ==========================================
echo Test Results
echo ==========================================
echo.

REM Check for test results
if exist "test-results.json" (
    echo %GREEN%✓ Test results saved: test-results.json%NC%
)

REM Check for HTML report
if exist "playwright-report" (
    echo %GREEN%✓ HTML report generated: playwright-report\index.html%NC%

    if defined SHOW_REPORT (
        echo Opening test report in browser...
        call npx playwright show-report
    ) else (
        echo To view the report, run: npx playwright show-report
    )
)

REM Check for screenshots
if exist "test-results" (
    for /f %%i in ('dir /b /s test-results\*.png 2^>nul ^| find /c /v ""') do set SCREENSHOT_COUNT=%%i
    if !SCREENSHOT_COUNT! gtr 0 (
        echo Screenshots captured: !SCREENSHOT_COUNT!
        echo Location: test-results\
    )
)

echo.
echo ==========================================
echo Test Execution Summary
echo ==========================================
echo.

echo Test Environment:
echo   - URL: https://affiliate.mmmbet.xyz/commissions
echo   - Browser: Chromium (Desktop)
echo   - Test Suite: Commissions Page QA
echo.
echo Test Coverage:
echo   ✓ Page load performance
echo   ✓ Commissions list display
echo   ✓ Data validation
echo   ✓ Pagination controls
echo   ✓ Filter functionality
echo   ✓ Search functionality
echo   ✓ Column sorting
echo   ✓ Export functionality
echo   ✓ Console error detection
echo   ✓ Performance metrics
echo.

if !TEST_STATUS! equ 0 (
    echo %GREEN%✓ All tests completed!%NC%
) else (
    echo %YELLOW%⚠ Tests completed with warnings/failures%NC%
)

echo.
echo Next Steps:
echo   1. Review the HTML report: npx playwright show-report
echo   2. Check test-results.json for detailed results
echo   3. Update QA_COMMISSIONS_PAGE_TEST_RESULTS.md with findings
echo   4. Report any issues to the development team
echo.

exit /b !TEST_STATUS!
