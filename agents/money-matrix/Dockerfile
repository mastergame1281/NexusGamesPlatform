# Development Dockerfile for Money Matrix Agent
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies for building native modules
RUN apk add --no-cache python3 make g++ curl

# Copy package files (only package.json, not lock file to force fresh install)
COPY agents/money-matrix/package.json ./

# Install dependencies (fresh install for Alpine, no cache)
# Rebuild bcrypt from source for Alpine Linux compatibility
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /app/shared

# Copy application code (excluding node_modules which was already installed)
COPY agents/money-matrix/src ./src
COPY agents/money-matrix/*.json ./

# Build application
RUN npm run build

# Expose port
EXPOSE 8005

# Run as root to avoid permission issues in development
# USER node

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8005/health || exit 1

# Start application in production mode
CMD ["npm", "run", "start:prod"]
