# Development Dockerfile for GamMatrix Core Agent
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies for building native modules
RUN apk add --no-cache python3 make g++ curl

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy shared libraries
COPY --chown=node:node ../../shared /app/shared

# Copy application code
COPY --chown=node:node . .

# Build application
RUN npm run build

# Expose port
EXPOSE 8001

# Set user
USER node

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8001/health || exit 1

# Start application in development mode
CMD ["npm", "run", "start:dev"]
