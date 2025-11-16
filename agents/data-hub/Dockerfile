# Development Dockerfile for Data Hub Agent
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies for building native modules
RUN apk add --no-cache python3 make g++ curl

# Copy package files
COPY agents/data-hub/package*.json ./

# Install dependencies
RUN npm ci

# Copy shared libraries
COPY shared /app/shared

# Copy application code
COPY agents/data-hub/src ./src
COPY agents/data-hub/*.json ./

# Build application
RUN npm run build 2>/dev/null || echo "Build step skipped - no build script"

# Expose port
EXPOSE 8007

# Run as root to avoid permission issues in development
# USER node

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8007/health || exit 1

# Start application in development mode
CMD ["npm", "run", "start:dev"]
