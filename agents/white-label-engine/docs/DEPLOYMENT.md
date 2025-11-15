# Deployment Guide

## Prerequisites

- Node.js 20+
- PostgreSQL 16+
- nginx (for production)
- PM2 or systemd (for process management)
- SSL certificate (Let's Encrypt recommended)

## Development Deployment

### 1. Clone & Install

```bash
git clone <repository>
cd white-label-engine
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Update `.env`:
```env
NODE_ENV=development
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=white_label_engine
```

### 3. Database Setup

```bash
# Create database
createdb white_label_engine

# Start application (auto-sync enabled)
npm run start:dev
```

### 4. Access Application

- API: http://localhost:3000/api/v1
- Docs: http://localhost:3000/api/docs

## Production Deployment

### Option 1: Docker Deployment

#### 1. Create Dockerfile

```dockerfile
# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY --from=builder /app/dist ./dist

EXPOSE 3000

CMD ["node", "dist/main.js"]
```

#### 2. Create docker-compose.yml

```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DB_HOST=db
      - DB_PORT=5432
      - DB_USER=postgres
      - DB_PASSWORD=secure_password
      - DB_NAME=white_label_engine
    depends_on:
      - db
    restart: always

  db:
    image: postgres:16-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=secure_password
      - POSTGRES_DB=white_label_engine
    restart: always

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - app
    restart: always

volumes:
  postgres_data:
```

#### 3. Deploy

```bash
docker-compose up -d
```

### Option 2: PM2 Deployment

#### 1. Build Application

```bash
npm run build
```

#### 2. Install PM2

```bash
npm install -g pm2
```

#### 3. Create ecosystem.config.js

```javascript
module.exports = {
  apps: [{
    name: 'white-label-engine',
    script: 'dist/main.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    env_production: {
      NODE_ENV: 'production',
    }
  }]
};
```

#### 4. Start with PM2

```bash
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup
```

### Option 3: Systemd Service

#### 1. Create systemd service

```bash
sudo nano /etc/systemd/system/white-label-engine.service
```

```ini
[Unit]
Description=White Label Engine
After=network.target postgresql.service

[Service]
Type=simple
User=nodeuser
WorkingDirectory=/var/www/white-label-engine
ExecStart=/usr/bin/node dist/main.js
Restart=on-failure
Environment="NODE_ENV=production"
Environment="PORT=3000"

[Install]
WantedBy=multi-user.target
```

#### 2. Enable and start

```bash
sudo systemctl daemon-reload
sudo systemctl enable white-label-engine
sudo systemctl start white-label-engine
sudo systemctl status white-label-engine
```

## Nginx Configuration

### 1. Create nginx config

```bash
sudo nano /etc/nginx/sites-available/white-label-engine
```

```nginx
upstream white_label_backend {
    server localhost:3000;
}

server {
    listen 80;
    server_name api.yourdomain.com;

    # Redirect to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Proxy settings
    location / {
        proxy_pass http://white_label_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Static files
    location /uploads {
        alias /var/www/white-label-engine/uploads;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Rate limiting
    limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
    limit_req zone=api burst=20 nodelay;
}
```

### 2. Enable site

```bash
sudo ln -s /etc/nginx/sites-available/white-label-engine /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## SSL Certificate (Let's Encrypt)

```bash
sudo apt-get install certbot python3-certbot-nginx
sudo certbot --nginx -d api.yourdomain.com
sudo certbot renew --dry-run
```

## Database Setup (Production)

### 1. Create production database

```bash
sudo -u postgres psql
```

```sql
CREATE DATABASE white_label_engine;
CREATE USER wl_user WITH ENCRYPTED PASSWORD 'secure_password';
GRANT ALL PRIVILEGES ON DATABASE white_label_engine TO wl_user;
```

### 2. Configure PostgreSQL

Edit `/etc/postgresql/16/main/postgresql.conf`:

```conf
max_connections = 100
shared_buffers = 256MB
effective_cache_size = 1GB
maintenance_work_mem = 64MB
checkpoint_completion_target = 0.9
wal_buffers = 16MB
default_statistics_target = 100
random_page_cost = 1.1
effective_io_concurrency = 200
```

### 3. Backup configuration

```bash
# Create backup script
nano /var/backups/backup-db.sh
```

```bash
#!/bin/bash
BACKUP_DIR="/var/backups/postgres"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
pg_dump white_label_engine | gzip > $BACKUP_DIR/backup_$TIMESTAMP.sql.gz

# Keep only last 7 days
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +7 -delete
```

```bash
chmod +x /var/backups/backup-db.sh
crontab -e
# Add: 0 2 * * * /var/backups/backup-db.sh
```

## Environment Variables (Production)

```env
NODE_ENV=production
PORT=3000
PUBLIC_URL=https://api.yourdomain.com

DB_HOST=localhost
DB_PORT=5432
DB_USER=wl_user
DB_PASSWORD=secure_password
DB_NAME=white_label_engine
DB_SSL=true

JWT_SECRET=your-very-secure-secret-key-here
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

CORS_ORIGIN=https://admin.yourdomain.com

THROTTLE_TTL=60000
THROTTLE_LIMIT=100
```

## Monitoring

### 1. PM2 Monitoring

```bash
pm2 monit
pm2 logs white-label-engine
```

### 2. Health Check Endpoint

Add to your NestJS app:

```typescript
@Get('health')
healthCheck() {
  return {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  };
}
```

### 3. External Monitoring

Configure with services like:
- UptimeRobot
- Pingdom
- New Relic
- DataDog

## Performance Optimization

### 1. Enable Compression

```typescript
// main.ts
import * as compression from 'compression';
app.use(compression());
```

### 2. Database Indexing

Ensure indexes are created:

```sql
CREATE INDEX idx_tenant_id ON players(tenant_id);
CREATE INDEX idx_tenant_id ON wallets(tenant_id);
CREATE INDEX idx_tenant_subdomain ON tenants(subdomain);
CREATE INDEX idx_api_key ON tenant_api_keys(key);
```

### 3. Connection Pooling

```typescript
// database.module.ts
extra: {
  max: 20,
  idleTimeoutMillis: 30000,
}
```

## Security Checklist

- [ ] Enable HTTPS/SSL
- [ ] Set secure environment variables
- [ ] Configure CORS properly
- [ ] Enable rate limiting
- [ ] Use strong database passwords
- [ ] Disable database auto-sync in production
- [ ] Enable security headers
- [ ] Configure firewall (UFW)
- [ ] Regular security updates
- [ ] Database backups
- [ ] Monitor logs

## Scaling

### Horizontal Scaling

```yaml
# docker-compose.yml
services:
  app:
    build: .
    deploy:
      replicas: 3
    # ...

  nginx:
    # Configure load balancing
```

### Database Replication

Configure PostgreSQL master-replica setup for read scaling.

## Troubleshooting

### Application won't start

```bash
# Check logs
pm2 logs white-label-engine
journalctl -u white-label-engine -f

# Check ports
netstat -tlnp | grep 3000
```

### Database connection issues

```bash
# Test connection
psql -h localhost -U wl_user -d white_label_engine

# Check PostgreSQL status
sudo systemctl status postgresql
```

### High memory usage

```bash
# Monitor
pm2 monit

# Restart if needed
pm2 restart white-label-engine
```

## Rollback Procedure

```bash
# With PM2
pm2 stop white-label-engine
git checkout previous-version
npm ci
npm run build
pm2 restart white-label-engine

# With Docker
docker-compose down
git checkout previous-version
docker-compose up -d
```
