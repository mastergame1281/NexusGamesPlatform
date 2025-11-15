# Deployment Guide

## Prerequisites

- Docker and Docker Compose installed
- Node.js 20+ (for local builds)
- SSL certificates (for production)
- Access to NexusGames network

## Environment Variables

Create a `.env` file in the project root:

```env
# API Configuration
NEXT_PUBLIC_API_URL=https://api.nexusgames.com
NEXT_PUBLIC_WS_URL=wss://api.nexusgames.com

# Authentication
NEXTAUTH_URL=https://operator.nexusgames.com
NEXTAUTH_SECRET=<generate-secure-random-string>

# Feature Flags
NEXT_PUBLIC_ENABLE_ANALYTICS=true
NEXT_PUBLIC_ENABLE_CHAT=true

# External Services (Optional)
NEXT_PUBLIC_SENTRY_DSN=
```

## Local Development

1. Install dependencies:
```bash
npm install
```

2. Run development server:
```bash
npm run dev
```

3. Open http://localhost:3000

## Docker Deployment

### Quick Start

```bash
# Build and run with Docker Compose
npm run deploy
```

### Manual Docker Build

```bash
# Build Docker image
docker build -t nexusgames/operator-dashboard:latest .

# Run container
docker run -d \
  --name operator-dashboard \
  -p 3000:3000 \
  --env-file .env \
  nexusgames/operator-dashboard:latest
```

### Docker Compose

```bash
# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## Production Deployment

### 1. Build for Production

```bash
npm run build
```

### 2. Deploy with Docker

```bash
# Build production image
npm run docker:build

# Push to registry (if using private registry)
docker tag nexusgames/operator-dashboard:latest registry.nexusgames.com/operator-dashboard:latest
docker push registry.nexusgames.com/operator-dashboard:latest

# Deploy to server
ssh user@production-server << 'EOF'
cd /opt/nexusgames/operator-dashboard
docker-compose pull
docker-compose up -d
EOF
```

### 3. Nginx Reverse Proxy

Copy `nginx.conf` to your Nginx configuration directory:

```bash
sudo cp nginx.conf /etc/nginx/sites-available/operator-dashboard
sudo ln -s /etc/nginx/sites-available/operator-dashboard /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 4. SSL Certificates

#### Using Let's Encrypt

```bash
sudo certbot --nginx -d operator.nexusgames.com
```

#### Using Custom Certificates

Place your certificates in `/etc/nginx/ssl/`:
- `operator.crt` - SSL certificate
- `operator.key` - Private key

## Health Checks

The application includes a health check endpoint:

```bash
curl http://localhost:3000/api/health
```

Docker health check runs automatically every 30 seconds.

## Monitoring

### Application Logs

```bash
# Docker logs
docker logs -f operator-dashboard

# Docker Compose logs
npm run docker:logs
```

### Performance Monitoring

Consider integrating:
- Sentry for error tracking
- Google Analytics or Mixpanel for usage analytics
- Prometheus for metrics collection

## Scaling

### Horizontal Scaling

```bash
# Scale to 3 instances
docker-compose up -d --scale operator-dashboard=3
```

### Load Balancing

Use Nginx upstream configuration for multiple instances:

```nginx
upstream operator_dashboard {
    server operator-dashboard-1:3000;
    server operator-dashboard-2:3000;
    server operator-dashboard-3:3000;
}
```

## Backup and Recovery

### Database Backups

If using a database for sessions/cache:

```bash
# Backup
docker exec postgres pg_dump -U postgres nexusgames > backup.sql

# Restore
docker exec -i postgres psql -U postgres nexusgames < backup.sql
```

### Configuration Backups

```bash
# Backup environment variables
cp .env .env.backup.$(date +%Y%m%d)

# Backup Nginx config
sudo cp /etc/nginx/sites-available/operator-dashboard nginx.conf.backup
```

## Rollback

### Docker Rollback

```bash
# Stop current version
docker-compose down

# Pull previous version
docker pull registry.nexusgames.com/operator-dashboard:previous-tag

# Update docker-compose.yml with previous tag
# Then restart
docker-compose up -d
```

## Troubleshooting

### Container Won't Start

```bash
# Check logs
docker logs operator-dashboard

# Check environment variables
docker exec operator-dashboard env
```

### Port Already in Use

```bash
# Find process using port 3000
sudo lsof -i :3000

# Kill process or change port in docker-compose.yml
```

### Build Failures

```bash
# Clean build cache
docker system prune -a

# Rebuild without cache
docker build --no-cache -t nexusgames/operator-dashboard:latest .
```

## Security Checklist

- [ ] SSL/TLS certificates configured
- [ ] Environment variables secured (not in git)
- [ ] NEXTAUTH_SECRET generated with strong randomness
- [ ] Firewall rules configured
- [ ] API rate limiting enabled
- [ ] CORS configured properly
- [ ] Security headers set (via Nginx)
- [ ] Regular security updates applied

## Updates

### Minor Updates

```bash
# Pull latest code
git pull origin main

# Rebuild and redeploy
npm run deploy
```

### Major Updates

1. Review CHANGELOG.md
2. Test in staging environment
3. Backup production data
4. Deploy during maintenance window
5. Monitor logs for errors
6. Have rollback plan ready

## Support

For deployment issues:
- Check logs: `npm run docker:logs`
- Review documentation: https://docs.nexusgames.com
- Contact DevOps team: devops@nexusgames.com
