# NetworkPolicy Architecture

Visual guide to NexusGames platform network security architecture.

## Zero-Trust Network Topology

```
                           ┌─────────────────────────────────────┐
                           │      Internet / Azure LB            │
                           │      0.0.0.0/0 (Public)             │
                           └──────────────┬──────────────────────┘
                                          │
                                 ┌────────▼────────┐
                                 │  Ingress Rules  │
                                 │  - Port 8000    │
                                 │  - Port 8443    │
                                 └────────┬────────┘
                                          │
┌─────────────────────────────────────────▼───────────────────────────────────┐
│                          Gateway Namespace                                  │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────────┐    │
│  │                     API Gateway (Kong)                             │    │
│  │  - Public ingress: 8000 (HTTP), 8443 (HTTPS)                      │    │
│  │  - Egress to ALL application services                             │    │
│  │  - Rate limiting, authentication, routing                         │    │
│  └───────────┬────────────────────────────────────┬───────────────────┘    │
└──────────────┼────────────────────────────────────┼────────────────────────┘
               │                                    │
       ┌───────▼─────────┐                 ┌────────▼────────┐
       │  Egress Rule    │                 │  Egress Rule    │
       │  Port 8080      │                 │  Port 8080      │
       └───────┬─────────┘                 └────────┬────────┘
               │                                    │
┌──────────────▼────────────────────────────────────▼─────────────────────────┐
│                        Applications Namespace                               │
│                                                                             │
│  ┌──────────────┐   ┌──────────────────┐   ┌────────────────────┐         │
│  │ Auth Service │   │  Money Matrix    │   │  GamMatrix Core    │         │
│  │              │   │  [PCI CRITICAL]  │   │                    │         │
│  │  Ingress:    │   │  Ingress:        │   │  Ingress:          │         │
│  │  - Gateway   │   │  - Gateway ONLY  │   │  - Gateway         │         │
│  │  - Services  │   │                  │   │  - Casino Engine   │         │
│  │              │   │  Egress:         │   │  - Bonus Engine    │         │
│  │  Egress:     │   │  - PostgreSQL    │   │                    │         │
│  │  - PostgreSQL│   │  - Kafka SSL     │   │  Egress:           │         │
│  │  - Redis     │   │  - Payment IPs   │   │  - PostgreSQL      │         │
│  │  - OAuth IPs │   │  - NO INTERNET   │   │  - Redis           │         │
│  └──────┬───────┘   └─────────┬────────┘   │  - Kafka           │         │
│         │                     │             │  - Money Matrix    │         │
│         │                     │             │  - Game Provider   │         │
│         │                     │             │    IPs             │         │
│         │                     │             └─────────┬──────────┘         │
│         │                     │                       │                    │
└─────────┼─────────────────────┼───────────────────────┼────────────────────┘
          │                     │                       │
          │      ┌──────────────┼───────────────────────┼──────────┐
          │      │              │                       │          │
          │      │              │                       │          │
  ┌───────▼──────▼──┐   ┌───────▼────────┐   ┌─────────▼───────┐  │
  │   PostgreSQL    │   │     Kafka      │   │     Redis       │  │
  │   (data ns)     │   │  (kafka ns)    │   │   (redis ns)    │  │
  │                 │   │                │   │                 │  │
  │  Ingress:       │   │  Ingress:      │   │  Ingress:       │  │
  │  - Applications │   │  - Applications│   │  - Applications │  │
  │  - Gateway      │   │                │   │  - Gateway      │  │
  │                 │   │  Ports:        │   │                 │  │
  │  Port: 5432     │   │  - 9092 (TCP)  │   │  Port: 6379     │  │
  └─────────────────┘   │  - 9093 (SSL)  │   └─────────────────┘  │
                        └────────────────┘                         │
                                                                   │
┌──────────────────────────────────────────────────────────────────▼───────┐
│                        Monitoring Namespace                              │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │                      Prometheus                                │     │
│  │  Egress to ALL namespaces for metrics scraping                │     │
│  │  - applications:9090                                           │     │
│  │  - gateway:8100                                                │     │
│  │  - kafka:9308                                                  │     │
│  │  - redis:9121                                                  │     │
│  │  - data:9187                                                   │     │
│  └────────────────────────────────────────────────────────────────┘     │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │                        Grafana                                 │     │
│  │  Ingress: Gateway (admin access)                              │     │
│  │  Egress: Prometheus                                           │     │
│  └────────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────────┘
```

## Default Deny-All Baseline

Every namespace starts with deny-all policies:

```
┌─────────────────────────────┐
│      Any Namespace          │
│                             │
│  ┌───────────────────────┐  │
│  │   Default Deny All    │  │
│  │   Ingress: DENY       │  │
│  │   Egress:  DENY       │  │
│  └───────────────────────┘  │
│                             │
│  ┌───────────────────────┐  │
│  │  Explicit Allow Rules │  │
│  │  (overlay on deny)    │  │
│  └───────────────────────┘  │
└─────────────────────────────┘
```

## Money Matrix - PCI DSS Isolation

```
┌──────────────────────────────────────────────────────────────┐
│                     Money Matrix Pod                         │
│                   [PCI DSS Critical]                         │
└────────────┬─────────────────────────────────┬───────────────┘
             │                                 │
    ┌────────▼────────┐               ┌────────▼────────┐
    │   Ingress       │               │    Egress       │
    │   RESTRICTED    │               │   RESTRICTED    │
    └────────┬────────┘               └────────┬────────┘
             │                                 │
    ┌────────▼───────────────┐    ┌───────────▼──────────────────┐
    │  ONLY from:            │    │  ONLY to:                    │
    │  - api-gateway         │    │  - PostgreSQL (money-db)     │
    │                        │    │  - Kafka (SSL port 9093)     │
    │  Blocked:              │    │  - Whitelisted Payment IPs:  │
    │  - Direct service      │    │    * Stripe: X.X.X.X/32      │
    │    calls               │    │    * PayPal: X.X.X.X/20      │
    │  - External requests   │    │                              │
    │                        │    │  Blocked:                    │
    │                        │    │  - General internet          │
    │                        │    │  - Other services            │
    │                        │    │  - Non-whitelisted IPs       │
    └────────────────────────┘    └──────────────────────────────┘
```

## Traffic Flow Examples

### Successful User Login Flow

```
1. User Browser
   │
   └──> HTTPS/443
        │
2. Azure Load Balancer
   │
   └──> Port 8443 (allowed by gateway NetworkPolicy)
        │
3. API Gateway (Kong)
   │
   └──> Port 8080 (allowed by auth-service NetworkPolicy)
        │
4. Auth Service
   │
   ├──> Port 5432 (allowed: PostgreSQL access)
   │    │
   │    └──> PostgreSQL (user credentials)
   │
   ├──> Port 6379 (allowed: Redis access)
   │    │
   │    └──> Redis (session storage)
   │
   └──> HTTPS/443 (allowed: OAuth provider IPs)
        │
        └──> Azure AD / Google OAuth
```

### Successful Payment Flow

```
1. API Gateway
   │
   └──> Port 8080 (allowed by money-matrix NetworkPolicy)
        │
2. Money Matrix
   │
   ├──> Port 5432 (allowed: money-matrix-db instance)
   │    │
   │    └──> PostgreSQL (transaction data)
   │
   ├──> Port 9093 (allowed: Kafka SSL)
   │    │
   │    └──> Kafka (transaction events)
   │
   └──> HTTPS/443 (allowed: whitelisted payment IPs)
        │
        └──> Stripe API (X.X.X.X/32)
```

### Blocked Unauthorized Access

```
1. Unauthorized Pod (default namespace)
   │
   └──> Port 8080 (attempt to reach money-matrix)
        │
        X BLOCKED by NetworkPolicy
        │
        (no matching ingress rule)
```

### Blocked Data Exfiltration Attempt

```
1. Money Matrix Pod
   │
   └──> HTTPS/443 (attempt to reach malicious.com)
        │
        X BLOCKED by NetworkPolicy
        │
        (not in whitelisted IPs)
```

## Policy Precedence

```
┌─────────────────────────────────────────────────┐
│            Policy Application Order             │
├─────────────────────────────────────────────────┤
│  1. Default Deny All                            │
│     (default-deny.yaml)                         │
│     Priority: Lowest                            │
├─────────────────────────────────────────────────┤
│  2. Namespace Policies                          │
│     (namespaces/*.yaml)                         │
│     Priority: Medium                            │
├─────────────────────────────────────────────────┤
│  3. Service-Specific Policies                   │
│     (services/*.yaml)                           │
│     Priority: Highest                           │
├─────────────────────────────────────────────────┤
│  4. Production Overlay (if applied)             │
│     (overlays/production/*)                     │
│     Priority: Override                          │
└─────────────────────────────────────────────────┘

Note: Kubernetes NetworkPolicy is additive.
Multiple policies on the same pod create a UNION of allowed traffic.
```

## DNS Access Pattern

All namespaces include DNS access (required for service discovery):

```
┌──────────────────┐         Port 53 UDP/TCP       ┌──────────────────┐
│   Any Pod        │────────────────────────────────>│   CoreDNS       │
│   (any namespace)│         (allowed)              │   (kube-system) │
└──────────────────┘                                └──────────────────┘

Selector:
  to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
    - podSelector:
        matchLabels:
          k8s-app: kube-dns
```

## Monitoring Access Pattern

Prometheus can scrape metrics from all namespaces:

```
┌──────────────────┐      Metrics Scraping        ┌──────────────────┐
│   Prometheus     │──────────────────────────────>│   Applications  │
│   (monitoring)   │──────────────────────────────>│   Gateway       │
│                  │──────────────────────────────>│   Kafka         │
│                  │──────────────────────────────>│   Redis         │
│                  │──────────────────────────────>│   Data          │
└──────────────────┘      Ports: 9090, 8100, etc. └──────────────────┘

This allows observability without compromising security.
```

## Label Requirements

### Namespace Labels (Required)

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: applications
  labels:
    kubernetes.io/metadata.name: applications  # REQUIRED for policy selectors
```

### Pod Labels (Required)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: auth-service
  namespace: applications
spec:
  template:
    metadata:
      labels:
        app: auth-service                         # REQUIRED for service policy
        app.kubernetes.io/component: service      # REQUIRED for namespace policy
```

## Policy Testing Strategy

```
┌────────────────────────────────────────────────────────────┐
│                   Testing Methodology                      │
├────────────────────────────────────────────────────────────┤
│  1. YAML Validation                                        │
│     └─> kubectl apply --dry-run=client                    │
├────────────────────────────────────────────────────────────┤
│  2. Kustomize Build                                        │
│     └─> kubectl kustomize infrastructure/k8s/base/policies│
├────────────────────────────────────────────────────────────┤
│  3. Policy Completeness                                    │
│     └─> Check for default deny, DNS, critical services    │
├────────────────────────────────────────────────────────────┤
│  4. Live Connectivity Tests                                │
│     ├─> Test allowed connections (should succeed)         │
│     └─> Test blocked connections (should fail)            │
├────────────────────────────────────────────────────────────┤
│  5. PCI DSS Compliance Validation                          │
│     └─> Verify Money Matrix isolation                     │
└────────────────────────────────────────────────────────────┘

Run: ./validate-policies.sh && ./test-policies.sh
```

## Security Boundaries

```
┌─────────────────────────────────────────────────────────────┐
│                    Security Zones                           │
├─────────────────────────────────────────────────────────────┤
│  Public Zone (Internet-facing)                              │
│  - API Gateway                                              │
│  - Ingress from 0.0.0.0/0                                   │
│  - High threat exposure                                     │
├─────────────────────────────────────────────────────────────┤
│  Application Zone (Internal services)                       │
│  - Auth Service, GamMatrix Core, etc.                       │
│  - Service-to-service communication                         │
│  - Medium threat exposure                                   │
├─────────────────────────────────────────────────────────────┤
│  Cardholder Data Environment (PCI DSS Critical)             │
│  - Money Matrix ONLY                                        │
│  - Strictest network isolation                              │
│  - No general internet access                               │
│  - Payment provider IPs whitelisted                         │
│  - High compliance requirements                             │
├─────────────────────────────────────────────────────────────┤
│  Data Zone (Persistent storage)                             │
│  - PostgreSQL, Redis, Kafka                                 │
│  - Only accessible by application zone                      │
│  - No direct external access                                │
├─────────────────────────────────────────────────────────────┤
│  Monitoring Zone (Observability)                            │
│  - Prometheus, Grafana                                      │
│  - Read-only access to all zones                            │
│  - Minimal threat surface                                   │
└─────────────────────────────────────────────────────────────┘
```

## Deployment Workflow

```
1. Development
   └─> Apply base policies
       └─> kubectl apply -k infrastructure/k8s/base/policies/

2. Staging
   └─> Apply base policies + initial production overlays
       └─> Test with dummy payment IPs

3. Production
   └─> Update production overlays with real IPs
       └─> Gradual rollout:
           1. Monitoring namespace
           2. Data namespaces (Kafka, Redis)
           3. Non-critical services
           4. Money Matrix (change window)
           5. API Gateway (last)

4. Post-Deployment
   └─> Monitor for 24 hours
       └─> Run ./test-policies.sh
           └─> Check application logs
               └─> PCI compliance audit
```

## Key Design Decisions

1. **Default Deny Everything**: Fail-safe approach, explicit allow only
2. **Money Matrix Isolation**: NO general internet, whitelisted IPs only
3. **Gateway as Single Entry Point**: All external traffic through Kong
4. **DNS Always Allowed**: Required for Kubernetes service discovery
5. **Monitoring Read-Only**: Prometheus can scrape but not modify
6. **Namespace Labels Required**: Policies use namespaceSelector
7. **Production Overlays**: Environment-specific IP whitelists
8. **Kustomize for Management**: Base + overlays for different environments

## Compliance Mapping

### PCI DSS Requirements

| Requirement | Implementation |
|-------------|----------------|
| 1.2.1 - Network segmentation | Namespace isolation + NetworkPolicy |
| 1.3 - Prohibit direct public access | API Gateway as single entry point |
| 1.3.4 - Restrict outbound traffic | Money Matrix egress restrictions |
| 10 - Track and monitor network access | Audit logging to Azure Monitor |

### GDPR Data Protection

- Network isolation prevents unauthorized data access
- Money Matrix cannot exfiltrate data (no internet access)
- All traffic logged for audit trail

## Performance Considerations

- NetworkPolicy has minimal performance overhead (<1% CPU)
- CNI plugin (Calico/Cilium) provides efficient eBPF-based enforcement
- Policies are enforced at kernel level (not proxy overhead)
- Monitoring scraping not affected by policies

## Next Steps

1. Review [README.md](README.md) for full documentation
2. Complete [PRODUCTION-CHECKLIST.md](PRODUCTION-CHECKLIST.md)
3. Review [QUICK-START.md](QUICK-START.md) for deployment
4. Update production IPs in overlays
5. Deploy to development/staging first
6. Run validation and testing scripts
7. Schedule production deployment
