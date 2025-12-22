# NexusGamesPlatform - Routing Architecture

## Table of Contents
1. [Overview](#overview)
2. [Routing Strategy](#routing-strategy)
3. [NGINX Ingress Layer](#nginx-ingress-layer)
4. [Kong API Gateway Layer](#kong-api-gateway-layer)
5. [Traffic Flow Patterns](#traffic-flow-patterns)
6. [SSL/TLS Termination](#ssltls-termination)
7. [Performance Considerations](#performance-considerations)
8. [High Availability](#high-availability)
9. [Monitoring and Observability](#monitoring-and-observability)
10. [Troubleshooting](#troubleshooting)

---

## Overview

The NexusGamesPlatform routing architecture uses a **two-tier ingress strategy** optimized for both performance and feature richness:

- **NGINX Ingress Controller** - Front door for all traffic, handles SSL/TLS termination
- **Kong API Gateway** - Feature-rich API management for general traffic
- **Direct Routing** - High-performance paths for latency-sensitive callbacks

### Architecture Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                         Internet Traffic                                │
│              (Players, Game Providers, Payment Providers)               │
└──────────────────────────────┬─────────────────────────────────────────┘
                               │
                               │ HTTPS (443)
                               │ SSL/TLS Termination
                               ▼
              ┌────────────────────────────────┐
              │   NGINX Ingress Controller     │
              │   (cert-manager for SSL)       │
              │   Azure Load Balancer          │
              └────────────┬───────────────────┘
                           │
          ┌────────────────┼────────────────┐
          │                │                │
          ▼                ▼                ▼
    ┌─────────┐    ┌─────────────┐    ┌─────────┐
    │ Direct  │    │    Kong     │    │ Direct  │
    │ Route 1 │    │  Gateway    │    │ Route 2 │
    └────┬────┘    └──────┬──────┘    └────┬────┘
         │                │                 │
         ▼                ▼                 ▼
  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
  │ gammatrix-   │ │  All Other   │ │ money-       │
  │    core      │ │ Microservices│ │   matrix     │
  │              │ │              │ │              │
  │ (callbacks)  │ │ (API calls)  │ │ (webhooks)   │
  └──────────────┘ └──────────────┘ └──────────────┘

Legend:
  Direct Route 1: callback.{env}.nexusgames.xyz → gammatrix-core
  Direct Route 2: webhook.{env}.nexusgames.xyz → money-matrix
  Kong Gateway: api.{env}.nexusgames.xyz → Kong → Services
```

---

## Routing Strategy

### 1. Direct Routes (High Performance)

**Purpose:** Minimize latency for time-sensitive, high-throughput operations

#### Route 1: Game Provider Callbacks
```
Domain: callback.staging.nexusgames.xyz
        callback.prod.nexusgames.xyz

Pattern: /v1/api/seamless/*

Destination: gammatrix-core service (Port 3001)

Examples:
  POST /v1/api/seamless/balance
  POST /v1/api/seamless/withdraw
  POST /v1/api/seamless/deposit
  POST /v1/api/seamless/pushbetdata
```

**Why Direct?**
- Game sessions require <50ms response time
- Providers (GSC, Relax, Softswiss) send 1000s of requests per minute
- No need for Kong features (rate limiting handled by provider contracts)
- SSL termination at NGINX is sufficient

#### Route 2: Payment Provider Webhooks
```
Domain: webhook.staging.nexusgames.xyz
        webhook.prod.nexusgames.xyz

Pattern: /v1/api/paymentprovider/*

Destination: money-matrix service (Port 3003)

Examples:
  POST /v1/api/paymentprovider/stripe/webhook
  POST /v1/api/paymentprovider/paypal/webhook
  POST /v1/api/paymentprovider/skrill/webhook
```

**Why Direct?**
- Payment notifications must be processed immediately
- Idempotency handled at application level
- Provider IP whitelisting configured in NGINX
- PCI DSS compliance requires direct, auditable path

### 2. Kong Gateway Routes (Feature-Rich)

**Purpose:** Leverage Kong's advanced API management features

```
Domain: api.staging.nexusgames.xyz
        api.prod.nexusgames.xyz

Pattern: /*

Destination: Kong Gateway → Microservices

Examples:
  POST /auth/login → auth-service
  GET /players/{id} → gammatrix-core
  POST /bonuses/claim → bonus-engine
  GET /games → casino-engine
```

**Kong Features Used:**
- Rate limiting (1000 req/min per client IP)
- JWT validation and transformation
- API key authentication for partners
- Request/response transformation
- CORS handling
- Analytics and logging
- Circuit breakers
- Retry policies

---

## NGINX Ingress Layer

### Configuration Overview

NGINX Ingress Controller serves as the **single entry point** for all platform traffic.

### Key Responsibilities

1. **SSL/TLS Termination**
   - Manages certificates via cert-manager + Let's Encrypt
   - TLS 1.2+ enforcement
   - Automatic certificate renewal

2. **Traffic Routing**
   - Host-based routing (callback.*, webhook.*, api.*)
   - Path-based routing (/v1/api/seamless/*, /v1/api/paymentprovider/*)
   - Direct service routing (bypassing Kong)

3. **Load Balancing**
   - Round-robin to backend pods
   - Health check integration
   - Automatic failover

4. **Security**
   - IP whitelisting for payment providers
   - Request size limits
   - Header validation
   - DDoS protection (Azure DDOS Protection)

### NGINX Ingress Resources

The platform uses **three separate Ingress resources**:

#### 1. Direct Route: Game Callbacks

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: gammatrix-callbacks-ingress
  namespace: applications
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
    nginx.ingress.kubernetes.io/proxy-connect-timeout: "5"
    nginx.ingress.kubernetes.io/proxy-send-timeout: "10"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "10"
spec:
  ingressClassName: nginx
  tls:
  - hosts:
    - callback.staging.nexusgames.xyz
    - callback.prod.nexusgames.xyz
    secretName: callback-tls-secret
  rules:
  - host: callback.staging.nexusgames.xyz
    http:
      paths:
      - path: /v1/api/seamless
        pathType: Prefix
        backend:
          service:
            name: gammatrix-core
            port:
              number: 3001
  - host: callback.prod.nexusgames.xyz
    http:
      paths:
      - path: /v1/api/seamless
        pathType: Prefix
        backend:
          service:
            name: gammatrix-core
            port:
              number: 3001
```

#### 2. Direct Route: Payment Webhooks

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: payment-webhooks-ingress
  namespace: applications
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/whitelist-source-range: |
      54.187.174.169/32,  # Stripe
      54.187.205.235/32,
      64.4.244.0/24,      # PayPal
      91.220.202.0/24,    # Skrill
      185.71.64.0/22      # Neteller
spec:
  ingressClassName: nginx
  tls:
  - hosts:
    - webhook.staging.nexusgames.xyz
    - webhook.prod.nexusgames.xyz
    secretName: webhook-tls-secret
  rules:
  - host: webhook.staging.nexusgames.xyz
    http:
      paths:
      - path: /v1/api/paymentprovider
        pathType: Prefix
        backend:
          service:
            name: money-matrix
            port:
              number: 3003
  - host: webhook.prod.nexusgames.xyz
    http:
      paths:
      - path: /v1/api/paymentprovider
        pathType: Prefix
        backend:
          service:
            name: money-matrix
            port:
              number: 3003
```

#### 3. Kong Gateway Route

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: kong-gateway-ingress
  namespace: applications
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "50m"
spec:
  ingressClassName: nginx
  tls:
  - hosts:
    - api.staging.nexusgames.xyz
    - api.prod.nexusgames.xyz
    secretName: api-tls-secret
  rules:
  - host: api.staging.nexusgames.xyz
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: kong-proxy
            port:
              number: 8000
  - host: api.prod.nexusgames.xyz
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: kong-proxy
            port:
              number: 8000
```

---

## Kong API Gateway Layer

### Purpose

Kong provides **feature-rich API management** for general platform traffic that benefits from:
- Rate limiting
- Authentication/authorization
- Request transformation
- Analytics
- Developer portal

### Kong Configuration

#### Service Definitions

Kong routes traffic to backend microservices via **Service** and **Route** objects:

```yaml
# Example: auth-service routing
apiVersion: configuration.konghq.com/v1
kind: KongService
metadata:
  name: auth-service
  namespace: applications
spec:
  host: auth-service.applications.svc.cluster.local
  port: 3000
  protocol: http
  retries: 3
  connect_timeout: 5000
  write_timeout: 60000
  read_timeout: 60000
---
apiVersion: configuration.konghq.com/v1
kind: KongRoute
metadata:
  name: auth-routes
  namespace: applications
spec:
  service: auth-service
  paths:
  - /auth
  strip_path: false
  protocols:
  - http
  - https
```

#### Plugins Applied

**Global Plugins:**
- `cors` - Cross-origin resource sharing
- `rate-limiting` - 1000 req/min per consumer
- `request-id` - Unique request tracking
- `prometheus` - Metrics export

**Service-Level Plugins:**
- `jwt` - JWT validation for protected endpoints
- `key-auth` - API key authentication for partners
- `response-transformer` - Header manipulation
- `request-transformer` - Request modification

**Route-Level Plugins:**
- `bot-detection` - Block malicious bots
- `ip-restriction` - IP whitelisting for admin endpoints

---

## Traffic Flow Patterns

### Pattern 1: Game Session Flow (Direct Route)

```
1. Player clicks "Play Now" on casino frontend
   └─> Frontend calls casino-engine to generate game launch URL

2. Game provider iframe loads in browser
   └─> Provider makes callback to platform

3. Provider → callback.prod.nexusgames.xyz/v1/api/seamless/balance
   └─> NGINX Ingress (SSL termination)
       └─> gammatrix-core:3001 (DIRECT - no Kong)
           └─> Response: { balance: 1000.00, currency: "USD" }

4. Player places bet
   └─> Provider → callback.prod.nexusgames.xyz/v1/api/seamless/debit
       └─> NGINX → gammatrix-core
           └─> Debit wallet, publish Kafka event

5. Player wins
   └─> Provider → callback.prod.nexusgames.xyz/v1/api/seamless/credit
       └─> NGINX → gammatrix-core
           └─> Credit wallet, publish Kafka event

Performance: <50ms average response time (P95 < 100ms)
Throughput: 10,000+ callbacks/minute during peak
```

### Pattern 2: Payment Webhook Flow (Direct Route)

```
1. Player initiates deposit via frontend
   └─> Frontend → api.prod.nexusgames.xyz/payments/deposit
       └─> NGINX → Kong → money-matrix
           └─> money-matrix redirects player to Stripe

2. Player completes payment on Stripe
   └─> Stripe sends webhook

3. Stripe → webhook.prod.nexusgames.xyz/v1/api/paymentprovider/stripe/webhook
   └─> NGINX Ingress (SSL termination + IP whitelist)
       └─> money-matrix:3003 (DIRECT - no Kong)
           └─> Validate signature, process deposit
           └─> Call gammatrix-core to credit wallet
           └─> Publish Kafka event

Performance: <200ms webhook processing
Security: IP whitelisting + signature validation
Reliability: Idempotency keys prevent double-processing
```

### Pattern 3: Standard API Flow (Kong Gateway)

```
1. Mobile app makes authenticated request
   └─> POST api.prod.nexusgames.xyz/bonuses/claim

2. NGINX Ingress
   └─> SSL termination
   └─> Route to Kong Gateway

3. Kong Gateway
   └─> Rate limiting check (1000 req/min)
   └─> JWT validation
   └─> CORS headers
   └─> Route to bonus-engine service

4. bonus-engine:3002
   └─> Process bonus claim
   └─> Validate tenant isolation
   └─> Publish Kafka event
   └─> Return response

5. Kong Gateway
   └─> Add response headers
   └─> Log metrics to Prometheus

6. NGINX → Client
   └─> Return response

Performance: <200ms average (P95 < 500ms)
Features: Rate limiting, JWT validation, analytics
```

---

## SSL/TLS Termination

### Certificate Management

**Tool:** cert-manager (Kubernetes native)

**Certificate Issuer:**
```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: devops@nexusgames.com
    privateKeySecretRef:
      name: letsencrypt-prod-key
    solvers:
    - http01:
        ingress:
          class: nginx
```

### Certificates Managed

| Domain | Wildcard | Renewal | Storage |
|--------|----------|---------|---------|
| callback.staging.nexusgames.xyz | No | Auto (90d) | callback-tls-secret |
| callback.prod.nexusgames.xyz | No | Auto (90d) | callback-tls-secret |
| webhook.staging.nexusgames.xyz | No | Auto (90d) | webhook-tls-secret |
| webhook.prod.nexusgames.xyz | No | Auto (90d) | webhook-tls-secret |
| api.staging.nexusgames.xyz | No | Auto (90d) | api-tls-secret |
| api.prod.nexusgames.xyz | No | Auto (90d) | api-tls-secret |

### TLS Configuration

**Minimum Version:** TLS 1.2
**Preferred Version:** TLS 1.3
**Cipher Suites:** Modern compatibility (excludes weak ciphers)

```yaml
# NGINX ConfigMap
apiVersion: v1
kind: ConfigMap
metadata:
  name: nginx-configuration
  namespace: ingress-nginx
data:
  ssl-protocols: "TLSv1.2 TLSv1.3"
  ssl-ciphers: "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384"
  ssl-prefer-server-ciphers: "on"
  hsts: "true"
  hsts-max-age: "31536000"
  hsts-include-subdomains: "true"
```

---

## Performance Considerations

### Latency Targets

| Route Type | Target P50 | Target P95 | Target P99 |
|------------|------------|------------|------------|
| Game Callbacks (Direct) | <30ms | <50ms | <100ms |
| Payment Webhooks (Direct) | <100ms | <200ms | <500ms |
| API via Kong | <150ms | <300ms | <800ms |

### Throughput Capacity

| Route Type | Expected RPS | Peak RPS | Max Capacity |
|------------|--------------|----------|--------------|
| Game Callbacks | 500 | 2,000 | 5,000 |
| Payment Webhooks | 50 | 200 | 500 |
| API via Kong | 1,000 | 3,000 | 10,000 |

### Optimization Strategies

**1. Connection Pooling**
- NGINX maintains persistent connections to backends
- HTTP/1.1 keep-alive enabled
- Connection pool size: 1024 per worker

**2. Caching**
- Static assets cached at NGINX level
- Cache-Control headers respected
- CDN integration for public assets (future)

**3. Compression**
- gzip compression enabled for responses >1KB
- Compression level: 6 (balance between CPU and size)
- MIME types: application/json, text/html, text/css

**4. Load Balancing**
- Algorithm: Round-robin with least connections fallback
- Health checks: Active probes every 10s
- Unhealthy threshold: 3 consecutive failures

---

## High Availability

### NGINX Ingress Controller

**Deployment Strategy:**
```yaml
replicas: 3  # Minimum in production
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxUnavailable: 1
    maxSurge: 1
```

**Anti-Affinity:**
- Pods spread across availability zones
- Node anti-affinity to prevent single-node failures

**Resource Allocation:**
```yaml
resources:
  requests:
    cpu: 500m
    memory: 512Mi
  limits:
    cpu: 2000m
    memory: 2Gi
```

### Kong Gateway

**Deployment Strategy:**
```yaml
replicas: 3  # Staging
replicas: 10 # Production (auto-scaling 3-20)
```

**Database:** PostgreSQL (Kong's state storage)
- High availability via Azure PostgreSQL Flexible Server
- Zone-redundant configuration in production

### Azure Load Balancer

**Type:** Standard SKU
**Distribution Mode:** 5-tuple hash (source IP, source port, destination IP, destination port, protocol)
**Health Probes:**
- Interval: 5 seconds
- Unhealthy threshold: 2 consecutive failures
- Probe path: `/healthz` (NGINX controller)

---

## Monitoring and Observability

### Metrics Collection

**NGINX Metrics:**
- Request rate (req/sec)
- Response time (P50, P95, P99)
- Error rate (4xx, 5xx)
- Active connections
- Bytes transmitted

**Kong Metrics:**
- Service-level request/response metrics
- Plugin execution time
- Database connection pool usage
- Cache hit/miss ratio

**Collection Method:**
- Prometheus exporters (NGINX exporter, Kong Prometheus plugin)
- Scrape interval: 30 seconds
- Retention: 15 days (Prometheus), 90 days (Azure Monitor)

### Dashboards

**Grafana Dashboards:**

1. **Ingress Overview**
   - Total requests/sec by ingress
   - Error rate by ingress
   - Latency percentiles
   - SSL certificate expiry status

2. **Direct Routes Performance**
   - Game callback latency (P50, P95, P99)
   - Payment webhook success rate
   - Request volume trends
   - Error breakdown

3. **Kong Gateway Metrics**
   - Requests by service
   - Plugin execution time
   - Rate limit hits
   - JWT validation failures

### Alerts

**Critical Alerts:**
- SSL certificate expiry <7 days
- Error rate >5% for 5 minutes
- P95 latency >500ms for game callbacks
- NGINX pod count <2

**Warning Alerts:**
- Error rate >1% for 10 minutes
- P95 latency >300ms for API calls
- SSL certificate expiry <30 days
- High memory usage (>80%)

---

## Troubleshooting

### Common Issues

#### 1. Game Callbacks Failing (502 Bad Gateway)

**Symptoms:**
- Players unable to launch games
- 502 errors on callback.nexusgames.xyz

**Diagnosis:**
```bash
# Check NGINX ingress logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=100

# Check gammatrix-core service
kubectl get svc -n applications gammatrix-core
kubectl get endpoints -n applications gammatrix-core

# Check gammatrix-core pods
kubectl get pods -n applications -l app=gammatrix-core
kubectl logs -n applications -l app=gammatrix-core --tail=50
```

**Resolution:**
- Verify gammatrix-core pods are running and ready
- Check service selector matches pod labels
- Verify health check endpoint responding
- Scale up pods if CPU/memory saturated

#### 2. SSL Certificate Not Renewing

**Symptoms:**
- Certificate expiry warnings
- Browser SSL errors

**Diagnosis:**
```bash
# Check certificate status
kubectl describe certificate callback-tls-secret -n applications

# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager --tail=100

# Check ACME challenge
kubectl get challenges -A
kubectl describe challenge <challenge-name> -n applications
```

**Resolution:**
- Verify DNS records pointing to load balancer
- Check ACME HTTP01 challenge reachability
- Manually trigger renewal: `kubectl delete secret callback-tls-secret -n applications`
- Verify cert-manager ClusterIssuer configuration

#### 3. Kong Gateway High Latency

**Symptoms:**
- API calls slow (>1s response time)
- Timeouts on frontend

**Diagnosis:**
```bash
# Check Kong pod resources
kubectl top pods -n applications -l app=kong

# Check Kong database connections
kubectl exec -n applications <kong-pod> -- kong health

# Check Kong configuration
kubectl get kongservices -A
kubectl get kongroutes -A
kubectl get kongplugins -A
```

**Resolution:**
- Scale Kong replicas if CPU/memory high
- Review plugin configuration (disable unnecessary plugins)
- Check PostgreSQL connection pool settings
- Verify backend service response times

#### 4. Payment Webhook IP Blocked

**Symptoms:**
- Payment provider reports webhook failures
- 403 errors in money-matrix logs

**Diagnosis:**
```bash
# Check NGINX ingress annotations
kubectl get ingress payment-webhooks-ingress -n applications -o yaml | grep whitelist

# Check NGINX controller ConfigMap
kubectl get configmap -n ingress-nginx nginx-configuration -o yaml

# Test webhook endpoint
curl -v https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/test
```

**Resolution:**
- Add payment provider IPs to whitelist annotation
- Verify provider documentation for current IP ranges
- Apply updated Ingress resource
- Test from provider's IP range

---

## Security Best Practices

### 1. SSL/TLS Hardening
- TLS 1.2 minimum (TLS 1.3 preferred)
- Strong cipher suites only
- HSTS enabled (max-age 1 year)
- Certificate pinning for critical providers (optional)

### 2. IP Whitelisting
- Payment webhooks: Provider IPs only
- Admin endpoints: Office/VPN IPs only
- Game callbacks: No IP restriction (providers use dynamic IPs)

### 3. Request Validation
- Maximum body size: 10MB (callbacks), 50MB (API)
- Timeout: 10s (callbacks), 60s (API)
- Header validation: Reject invalid/malformed headers

### 4. Rate Limiting
- NGINX level: 100 req/sec per IP (burst 200)
- Kong level: 1000 req/min per consumer (JWT-based)
- Abuse prevention: Auto-block on sustained violations

### 5. DDoS Protection
- Azure DDoS Protection Standard enabled
- NGINX rate limiting as first line of defense
- Cloudflare integration (future) for advanced protection

---

## Future Enhancements

### 1. Service Mesh Integration
- **Istio/Linkerd:** mTLS between services
- **Benefits:** Zero-trust security, advanced traffic management
- **Timeline:** Q2 2026

### 2. CDN Integration
- **Cloudflare/Azure Front Door:** Global edge caching
- **Benefits:** Lower latency for global users, DDoS protection
- **Timeline:** Q3 2026

### 3. API Gateway Migration
- **Kong → Azure API Management:** Fully managed service
- **Benefits:** Native Azure integration, lower maintenance
- **Timeline:** Under evaluation

### 4. GraphQL Gateway
- **Apollo Federation:** GraphQL API layer
- **Benefits:** Flexible querying, reduced over-fetching
- **Timeline:** Q4 2026

---

## Reference

### Related Documentation
- [ARCHITECTURE.md](../../infrastructure/docs/ARCHITECTURE.md) - Overall platform architecture
- [OVERVIEW.md](./OVERVIEW.md) - Microservices architecture
- [SECURITY.md](./SECURITY.md) - Security architecture

### External Resources
- [NGINX Ingress Controller](https://kubernetes.github.io/ingress-nginx/)
- [Kong Gateway Docs](https://docs.konghq.com/)
- [cert-manager Documentation](https://cert-manager.io/docs/)
- [Let's Encrypt](https://letsencrypt.org/)

### Version History
| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2025-12-22 | Platform Team | Initial NGINX-first architecture documentation |

---

**Document Maintained By:** NexusGames Platform Team
**Review Cycle:** Quarterly
**Last Updated:** 2025-12-22
