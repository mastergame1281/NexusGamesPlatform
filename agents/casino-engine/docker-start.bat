@echo off
echo Casino Engine - Docker Quick Start
echo ====================================
echo.

echo Checking Docker...
docker info >nul 2>&1
if errorlevel 1 (
    echo ERROR: Docker Desktop is not running
    echo Please start Docker Desktop and try again
    pause
    exit /b 1
)

echo Docker is running!
echo.

echo Starting services...
docker-compose up -d

echo.
echo Services starting...
echo.
echo Wait 30 seconds, then access:
echo - API Gateway: http://localhost:3000
echo - Game Catalog: http://localhost:3001/api/docs
echo - Provider Integration: http://localhost:3002/api/docs
echo - MinIO Console: http://localhost:9001
echo.
echo Run "docker-compose logs -f" to view logs
echo Run "docker-compose down" to stop services
echo.
pause
