# Development Dockerfile for GamMatrix Core Agent
# Build trigger: Security fixes for tenant filtering (2025-12-28)
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies for building native modules
RUN apk add --no-cache python3 make g++ curl

# Copy package files (only package.json, not lock file to force fresh install)
COPY agents/gammatrix-core/package.json ./

# Install dependencies (fresh install for Alpine, no cache)
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /app/shared

# Copy application code (excluding node_modules which was already installed)
COPY agents/gammatrix-core/src ./src
COPY agents/gammatrix-core/*.json ./

# Build application
RUN npm run build

# Expose port
EXPOSE 8001

# Run as root to avoid permission issues in development
# USER node

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3000/api/v1/health || exit 1

# Start application in production mode
CMD ["npm", "run", "start:prod"]
