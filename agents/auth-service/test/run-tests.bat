@echo off
REM Auth Service E2E Test Runner for Windows

echo ========================================
echo Auth Service E2E Test Runner
echo ========================================
echo.

REM Configuration
if "%AUTH_SERVICE_URL%"=="" set AUTH_SERVICE_URL=http://localhost:3000
if "%TENANT_ID%"=="" set TENANT_ID=default

echo Configuration:
echo   Auth Service URL: %AUTH_SERVICE_URL%
echo   Tenant ID: %TENANT_ID%
echo.

REM Check if service is running
echo Checking service health...
curl -f -s "%AUTH_SERVICE_URL%/health" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] Service is running
    echo.
) else (
    echo [ERROR] Service is not responding at %AUTH_SERVICE_URL%
    echo Please ensure the auth-service is running:
    echo   npm run start:dev (for local development)
    echo   or set AUTH_SERVICE_URL to your staging environment
    echo.
    exit /b 1
)

REM Run tests
echo Running E2E tests...
echo.

cd /d "%~dp0\.."

npm run test:e2e -- --verbose --detectOpenHandles

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ========================================
    echo [OK] All tests passed!
    echo ========================================
    exit /b 0
) else (
    echo.
    echo ========================================
    echo [ERROR] Some tests failed
    echo ========================================
    exit /b 1
)
