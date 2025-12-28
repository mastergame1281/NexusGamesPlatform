# Development Dockerfile for Partner Matrix Agent
# Use Alpine 3.19 which has better OpenSSL 1.1 support for Prisma
FROM node:20-alpine3.19

# Set working directory
WORKDIR /app

# Install dependencies for building native modules and OpenSSL for Prisma
RUN apk add --no-cache python3 make g++ curl openssl-dev

# Copy package files (only package.json, not lock file to force fresh install)
COPY agents/partner-matrix/package.json ./

# Install dependencies (fresh install for Alpine, no cache)
# Rebuild bcrypt from source for Alpine Linux compatibility
RUN npm install --no-package-lock && npm rebuild bcrypt --build-from-source

# Copy shared libraries
COPY shared /app/shared

# Copy libs folder
COPY libs /app/libs

# Copy application code (excluding node_modules which was already installed)
COPY agents/partner-matrix/src ./src
COPY agents/partner-matrix/*.json ./
COPY agents/partner-matrix/prisma ./prisma

# Generate Prisma Client
RUN npx prisma generate

# Build application
RUN npm run build

# Expose port
EXPOSE 8006

# Run as root to avoid permission issues in development
# USER node

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8006/health || exit 1

# Start application in production mode
CMD ["npm", "run", "start:prod"]
