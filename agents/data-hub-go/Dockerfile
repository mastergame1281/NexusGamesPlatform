# Data Hub Go Service Dockerfile
# Build context: repository root (.)

# Build stage
FROM golang:1.22-alpine AS builder

# Install build dependencies
RUN apk --no-cache add ca-certificates git tzdata

# Set working directory
WORKDIR /app

# Copy go mod file first (go.sum is optional)
COPY agents/data-hub-go/go.mod ./

# Download dependencies and generate go.sum
RUN go mod download

# Copy source code
COPY agents/data-hub-go/ .

# Tidy modules to ensure go.sum is correct
RUN go mod tidy

# Build the binary with optimizations
ARG VERSION=1.0.2
ARG BUILD_TIME
ARG GIT_COMMIT

RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-w -s -X main.version=${VERSION} -X main.buildTime=${BUILD_TIME} -X main.gitCommit=${GIT_COMMIT}" \
    -o /datahub \
    ./cmd/datahub

# Runtime stage
FROM alpine:3.19

# Add labels
LABEL maintainer="NexusGames Platform Team"
LABEL description="Data Hub - High-throughput stream processing with GDPR compliance"
LABEL version="1.0.2"

# Install runtime dependencies
RUN apk --no-cache add ca-certificates tzdata

# Create non-root user
RUN addgroup -g 1000 datahub && \
    adduser -u 1000 -G datahub -s /bin/sh -D datahub

# Set working directory
WORKDIR /app

# Copy binary from builder
COPY --from=builder /datahub .

# Copy timezone data
COPY --from=builder /usr/share/zoneinfo /usr/share/zoneinfo

# Set ownership
RUN chown -R datahub:datahub /app

# Switch to non-root user
USER 1000:1000

# Expose ports
# 8000 - HTTP API
# 9090 - Prometheus metrics
EXPOSE 8000 9090

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8000/health || exit 1

# Set environment variables
ENV TZ=UTC
ENV DATAHUB_SERVER_PORT=8000
ENV DATAHUB_METRICS_PORT=9090

# Run the binary
ENTRYPOINT ["./datahub"]
