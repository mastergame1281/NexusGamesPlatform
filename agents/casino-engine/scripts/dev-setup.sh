#!/bin/bash

echo "🎰 Casino Engine - Development Setup"
echo "===================================="
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker first."
    exit 1
fi

echo "✅ Docker is running"
echo ""

# Create .env if not exists
if [ ! -f .env ]; then
    echo "📝 Creating .env file from .env.example..."
    cp .env.example .env
    echo "✅ .env file created"
else
    echo "✅ .env file already exists"
fi

echo ""
echo "🚀 Starting infrastructure services..."
docker-compose up -d postgres redis minio

echo ""
echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 5

echo ""
echo "📦 Installing dependencies..."
npm install

echo ""
echo "🗄️  Running database migrations..."
docker exec -i casino-engine-postgres psql -U casino -d casino_engine < scripts/init-db.sql

echo ""
echo "✅ Setup complete!"
echo ""
echo "Next steps:"
echo "1. Configure provider API keys in .env file"
echo "2. Run 'npm run dev' to start all services"
echo "3. Visit http://localhost:3000 for API Gateway"
echo ""
echo "Service URLs:"
echo "- API Gateway: http://localhost:3000"
echo "- Game Catalog: http://localhost:3001/api/docs"
echo "- Provider Integration: http://localhost:3002/api/docs"
echo "- MinIO Console: http://localhost:9001"
echo ""
echo "Happy coding! 🎰"
