# Analytics Platform Service Dockerfile
# Multi-stage build for optimized production image
# Build context: repository root (.)

# Stage 1: Builder
FROM python:3.12-slim AS builder

WORKDIR /app

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install poetry
RUN pip install --no-cache-dir poetry==1.7.1

# Copy dependency files (paths relative to repo root)
COPY agents/analytics-platform/pyproject.toml ./

# Configure poetry and install dependencies (--only main for prod deps)
# --no-root skips installing the project itself (app dir copied later)
RUN poetry config virtualenvs.create false \
    && poetry install --only main --no-root --no-interaction --no-ansi

# Copy application code
COPY agents/analytics-platform/app ./app
COPY agents/analytics-platform/migrations ./migrations

# Stage 2: Production
FROM python:3.12-slim

WORKDIR /app

# Create non-root user for security (PCI DSS compliance)
RUN groupadd -r appgroup && useradd -r -g appgroup -u 1001 appuser

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=builder /usr/local/bin/uvicorn /usr/local/bin/uvicorn

# Copy application code and migrations
COPY --from=builder /app/app ./app
COPY --from=builder /app/migrations ./migrations

# Set ownership to non-root user
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/api/v1/health || exit 1

# Environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8000

# Run the application
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
