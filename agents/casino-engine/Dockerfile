# Casino Engine Agent v1.0.1
# Development Dockerfile for Casino Engine Agent
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies for building native modules
RUN apk add --no-cache python3 make g++ curl

# Copy package files
COPY agents/casino-engine/package*.json ./

# Copy application code first to install workspace dependencies
COPY agents/casino-engine/ .

# Install all dependencies (root + workspaces)
RUN npm install

# Install workspace dependencies for each service
RUN npm install --workspaces

# Copy shared libraries from root
COPY shared /app/shared

# Install shared common package dependencies
RUN if [ -d "./shared/common" ]; then cd ./shared/common && npm install --no-package-lock; fi

# Build application
RUN npm run build 2>/dev/null || echo "Build step skipped - no build script"

# Expose port
EXPOSE 8002

# Run as root to avoid permission issues in development
# USER node

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8002/health || exit 1

# Start application in production mode
CMD ["npm", "run", "start"]
