# CloudFlare CDN Setup Guide

## Overview
CloudFlare provides CDN, DDoS protection, WAF, and edge computing for the NexusGames platform.

## Prerequisites
- CloudFlare account
- Domain name (nexusgames.io)
- Terraform installed
- CloudFlare API token

## Features Configured

### 1. **Content Delivery Network (CDN)**
- Global edge network (300+ locations)
- Automatic static asset caching
- Dynamic content optimization
- Brotli compression
- HTTP/2 and HTTP/3 support

### 2. **Security (WAF)**
- DDoS protection (automatic)
- Web Application Firewall (OWASP Top 10)
- Rate limiting (1000 req/min per IP)
- Bot protection
- SSL/TLS encryption (Strict mode)
- TLS 1.2/1.3 only

### 3. **Performance**
- Argo Smart Routing
- Tiered Caching
- Early Hints
- 0-RTT Connection Resumption
- WebSocket support
- Edge computing (Workers)

### 4. **Reliability**
- Load balancing (multi-region)
- Health checks
- Automatic failover
- Always Online (serve cached pages during outages)

## Setup Steps

### 1. Obtain CloudFlare API Token

```bash
# Create API token at: https://dash.cloudflare.com/profile/api-tokens
# Required permissions:
# - Zone:Read
# - Zone Settings:Edit
# - DNS:Edit
# - Page Rules:Edit
# - Firewall Rules:Edit
# - Load Balancers:Edit
# - Workers:Edit

export CLOUDFLARE_API_TOKEN="your_api_token_here"
export CLOUDFLARE_ACCOUNT_ID="your_account_id_here"
```

### 2. Get Origin IP (from Kubernetes)

```bash
# Get LoadBalancer IP from NGINX Ingress
kubectl get svc -n ingress-nginx ingress-nginx-controller \
  -o jsonpath='{.status.loadBalancer.ingress[0].ip}'

# Save it for Terraform
export TF_VAR_origin_ip="YOUR_LOADBALANCER_IP"
```

### 3. Initialize Terraform

```bash
cd infrastructure/cloudflare

# Create terraform.tfvars file
cat > terraform.tfvars <<EOF
cloudflare_api_token  = "${CLOUDFLARE_API_TOKEN}"
cloudflare_account_id = "${CLOUDFLARE_ACCOUNT_ID}"
zone_name            = "nexusgames.io"
origin_ip            = "${TF_VAR_origin_ip}"
EOF

# Initialize Terraform
terraform init
```

### 4. Plan and Apply

```bash
# Review changes
terraform plan

# Apply configuration
terraform apply

# Confirm with 'yes'
```

### 5. Update Nameservers

```bash
# Get CloudFlare nameservers
terraform output nameservers

# Update your domain registrar to use CloudFlare nameservers
# Example:
# - ns1.cloudflare.com
# - ns2.cloudflare.com

# Wait for DNS propagation (can take 24-48 hours)
```

### 6. Verify Configuration

```bash
# Check DNS resolution
dig api.nexusgames.io
nslookup api.nexusgames.io

# Test HTTPS
curl -I https://api.nexusgames.io/api/v1/health

# Check SSL certificate
openssl s_client -connect api.nexusgames.io:443 -servername api.nexusgames.io

# Test WebSocket
wscat -c wss://ws.nexusgames.io/casino
```

## DNS Records Created

| Record | Type | Value | Proxied | Purpose |
|--------|------|-------|---------|---------|
| nexusgames.io | A | Origin IP | Yes | Main website |
| www | CNAME | nexusgames.io | Yes | WWW redirect |
| api | A | Origin IP | Yes | API endpoints |
| ws | A | Origin IP | Yes | WebSocket |
| cdn | A | Origin IP | Yes | Static assets |
| static | A | Origin IP | Yes | Static files |
| grafana | A | Origin IP | No | Monitoring (direct) |
| kibana | A | Origin IP | No | Logs (direct) |

## Caching Strategy

### API Endpoints (api.nexusgames.io)
- **Cache Level:** Bypass
- **Reason:** Dynamic content, user-specific data
- **Headers:** Cache-Control: no-cache

### Static Assets (static.nexusgames.io)
- **Edge Cache TTL:** 30 days
- **Browser Cache TTL:** 1 day
- **Reason:** Immutable static files (images, CSS, JS)

### CDN Assets (cdn.nexusgames.io)
- **Edge Cache TTL:** 7 days
- **Browser Cache TTL:** 4 hours
- **Reason:** Game assets, logos, media

## Security Configuration

### Rate Limiting
- **API:** 1000 requests/minute per IP
- **Action:** Challenge (CAPTCHA)
- **Bypass:** Authenticated users with valid JWT

### Bot Protection
- **Bad Bots:** Blocked
- **Good Bots:** Allowed (Google, Bing)
- **Unknown Bots:** Challenged

### Geo-Blocking
- **Disabled by default**
- **Can be enabled** for compliance (GDPR, local laws)
- **Configure** in Terraform: `cloudflare_firewall_rule.geo_block`

### DDoS Protection
- **Automatic:** Always on
- **Network Layer:** L3/L4 protection
- **Application Layer:** L7 protection
- **Custom Rules:** Via WAF

## Performance Optimization

### Argo Smart Routing
- **Enabled:** Yes
- **Cost:** $5/month + $0.10/GB
- **Benefit:** 30% faster response times on average

### Tiered Caching
- **Enabled:** Yes
- **Benefit:** Reduced origin load, faster cache hits

### Early Hints
- **Enabled:** Yes
- **Benefit:** Faster page loads (preload resources)

### HTTP/3 (QUIC)
- **Enabled:** Yes
- **Benefit:** Better performance on mobile networks

## Load Balancing (Multi-Region)

### Current Setup
- **Primary Pool:** US East (AWS us-east-1)
- **Failover:** Same region (HA within region)

### Future: Multi-Region
```hcl
# Add more pools in Terraform
resource "cloudflare_load_balancer_pool" "us_west" {
  name = "us-west-pool"
  origins {
    name    = "us-west-1"
    address = "west-origin-ip"
  }
}

resource "cloudflare_load_balancer_pool" "eu_west" {
  name = "eu-west-pool"
  origins {
    name    = "eu-west-1"
    address = "eu-origin-ip"
  }
}
```

### Steering Policy
- **Geo:** Route to nearest region
- **Session Affinity:** Sticky sessions (cookie-based)
- **Health Checks:** Every 60 seconds

## CloudFlare Workers (Edge Computing)

### API Router Worker
```javascript
// File: workers/api-router.js
addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request))
})

async function handleRequest(request) {
  const url = new URL(request.url)

  // Add security headers
  const headers = new Headers(request.headers)
  headers.set('X-Frame-Options', 'DENY')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-XSS-Protection', '1; mode=block')

  // Rate limiting (example)
  const rateLimit = await checkRateLimit(request.headers.get('CF-Connecting-IP'))
  if (!rateLimit.allowed) {
    return new Response('Rate limit exceeded', { status: 429 })
  }

  // Forward to origin
  const response = await fetch(request)

  // Modify response headers
  const modifiedResponse = new Response(response.body, response)
  modifiedResponse.headers.set('X-Powered-By', 'NexusGames-CDN')

  return modifiedResponse
}

async function checkRateLimit(ip) {
  // Implement rate limiting logic with KV store
  return { allowed: true }
}
```

## Monitoring & Analytics

### CloudFlare Analytics
- **Traffic:** Requests, bandwidth, cache hit ratio
- **Security:** Threats blocked, firewall events
- **Performance:** Response times, edge locations

### Integration with Prometheus
```yaml
# Add CloudFlare exporter to Prometheus
- job_name: 'cloudflare'
  static_configs:
  - targets: ['cloudflare-exporter:9199']
  params:
    zone: ['nexusgames.io']
```

### Grafana Dashboard
- Import CloudFlare dashboard: ID 11589
- Metrics: Cache hit ratio, bandwidth, threats

## Cost Estimation

### Free Plan (Currently)
- ✅ Unlimited DDoS protection
- ✅ SSL/TLS certificates
- ✅ CDN (unlimited bandwidth)
- ✅ Basic WAF
- ✅ Limited Page Rules (3)

### Pro Plan ($20/month) - Recommended
- ✅ All Free features
- ✅ 20 Page Rules
- ✅ Mobile optimization
- ✅ Image optimization
- ✅ Priority support

### Business Plan ($200/month) - Future
- ✅ All Pro features
- ✅ 50 Page Rules
- ✅ Advanced DDoS
- ✅ Custom SSL certificates
- ✅ 100% uptime SLA

### Enterprise (Custom pricing)
- ✅ Dedicated support
- ✅ Custom WAF rules
- ✅ Load balancing included
- ✅ 100% uptime SLA with SLA credits

## Troubleshooting

### Clear Cache
```bash
# Via Terraform
terraform taint cloudflare_page_rule.static_cache
terraform apply

# Via API
curl -X POST "https://api.cloudflare.com/client/v4/zones/{zone_id}/purge_cache" \
  -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data '{"purge_everything":true}'
```

### Check SSL/TLS Mode
```bash
# Should be "strict" or "full_strict"
curl -X GET "https://api.cloudflare.com/client/v4/zones/{zone_id}/settings/ssl" \
  -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}"
```

### View Firewall Events
```bash
# Login to CloudFlare dashboard
# Navigate to: Security > Events
# Or use GraphQL API
```

## Best Practices

1. **Cache Everything Static:** Use Page Rules
2. **Bypass API Cache:** Dynamic content should never be cached
3. **Enable HTTPS:** Always use SSL/TLS
4. **Monitor Cache Hit Ratio:** Aim for >90%
5. **Use Workers Sparingly:** Can add latency
6. **Set Appropriate TTLs:** Balance freshness vs performance
7. **Enable Argo:** For critical applications
8. **Test Failover:** Regularly test load balancer failover
9. **Monitor Costs:** Argo and Load Balancing have usage-based pricing
10. **Security First:** Enable all security features

## Maintenance

### Weekly
- Review analytics (cache hit ratio, threats)
- Check health check status

### Monthly
- Review rate limit effectiveness
- Optimize Page Rules
- Check for new CloudFlare features

### Quarterly
- Review and optimize Worker scripts
- Audit firewall rules
- Consider plan upgrades based on traffic

## Next Steps

1. Configure Terraform remote state
2. Set up CloudFlare Analytics in Grafana
3. Create custom Workers for specific use cases
4. Configure multi-region load balancing
5. Enable mobile optimization (Pro plan)
6. Set up automatic cache purging on deployments
