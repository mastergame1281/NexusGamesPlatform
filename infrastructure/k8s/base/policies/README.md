# Kubernetes Network Policies - Zero Trust Security

Production-grade Network Policies for NexusGames iGaming platform implementing zero-trust networking principles with PCI DSS compliance requirements.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    Internet / Azure LB                          │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTPS/443
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Gateway Namespace                            │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  API Gateway (Kong)                                      │   │
│  │  - Public ingress only                                   │   │
│  │  - Routes to all application services                    │   │
│  └──────────────────────────────────────────────────────────┘   │
└────────────────┬───────────────────────────────────┬────────────┘
                 │                                   │
                 ▼                                   ▼
┌─────────────────────────────────────────────────────────────────┐
│                Applications Namespace                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Auth Service │  │ Money Matrix │  │ GamMatrix    │          │
│  │              │  │ [PCI CRITICAL]│  │ Core         │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
│         │                 │                  │                   │
│         └─────────────────┼──────────────────┘                   │
│                           │                                      │
└───────────────────────────┼──────────────────────────────────────┘
                            │
            ┌───────────────┼───────────────┐
            ▼               ▼               ▼
    ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
    │ PostgreSQL   │ │ Redis        │ │ Kafka        │
    │ (data)       │ │ Namespace    │ │ Namespace    │
    └──────────────┘ └──────────────┘ └──────────────┘
```

## Zero Trust Principles

1. **Default Deny All**: All traffic blocked by default (ingress + egress)
2. **Explicit Allow**: Only explicitly defined traffic permitted
3. **Least Privilege**: Services can only access required resources
4. **Defense in Depth**: Multiple layers of network controls
5. **Namespace Isolation**: Strong boundaries between logical components

## Policy Structure

```
infrastructure/k8s/base/policies/
├── default-deny.yaml              # Baseline deny-all policies
├── namespaces/                    # Namespace-level policies
│   ├── applications.yaml          # Service-to-service + data access
│   ├── gateway.yaml              # API Gateway ingress/egress
│   ├── monitoring.yaml           # Prometheus scraping access
│   ├── kafka.yaml                # Event streaming access
│   └── redis.yaml                # Cache/session access
├── services/                      # Service-specific overrides
│   ├── auth-service.yaml         # Authentication service
│   ├── money-matrix.yaml         # Financial transactions [PCI]
│   ├── gammatrix-core.yaml       # Gaming engine
│   └── api-gateway.yaml          # Gateway detailed rules
└── kustomization.yaml            # Kustomize manifest
```

## PCI DSS Compliance

### Money Matrix - Critical Financial Service

**Strictest network isolation for payment processing:**

- **Ingress**: ONLY from api-gateway (no direct service access)
- **Egress**:
  - PostgreSQL (dedicated money-matrix-db instance)
  - Kafka (SSL/TLS encrypted port 9093 only)
  - Whitelisted payment provider IPs only
  - **NO general internet access** (prevents data exfiltration)

**Labels for compliance tracking:**
```yaml
labels:
  compliance: pci-dss
  security-level: critical
```

**Production Requirements:**
- Update payment provider IP whitelist in `services/money-matrix.yaml`
- Configure audit logging to centralized SIEM
- Enable NetworkPolicy audit logging in AKS/EKS

## Namespace Policies

### Applications Namespace

**Allowed Traffic:**
- DNS queries to kube-system (CoreDNS)
- Service-to-service communication within namespace (ports 8080, 8443, 3000)
- Egress to PostgreSQL (port 5432)
- Egress to Redis (port 6379)
- Egress to Kafka (ports 9092, 9093)

**Blocked Traffic:**
- Direct external internet access (must be explicitly allowed per service)
- Cross-namespace communication (except via gateway)

### Gateway Namespace

**Allowed Traffic:**
- Public ingress on ports 8000 (HTTP) and 8443 (HTTPS)
- Egress to all application services
- Egress to PostgreSQL for Kong configuration
- Egress to Redis for rate limiting

**Architecture:**
- Single entry point for all external traffic
- Implements rate limiting, authentication, routing
- No direct database access from applications

### Monitoring Namespace

**Allowed Traffic:**
- Prometheus scrapes metrics from all namespaces
- Grafana accesses Prometheus data source
- Access to Kubernetes API for service discovery

**Ports:**
- Application metrics: 8080, 9090, 9091
- Gateway metrics: 8100
- Kafka JMX: 9308
- Redis exporter: 9121
- PostgreSQL exporter: 9187

### Kafka Namespace

**Allowed Traffic:**
- Ingress from applications namespace (ports 9092, 9093)
- Inter-broker communication (Kafka clustering)
- ZooKeeper access for coordination

**Isolation:**
- No direct external access
- Only application services can produce/consume events

### Redis Namespace

**Allowed Traffic:**
- Ingress from applications namespace (port 6379)
- Ingress from gateway for rate limiting
- Inter-Redis communication for clustering (port 16379)

## Service-Specific Policies

### Auth Service

**Purpose**: Authentication and OAuth integration

**Ingress:**
- API Gateway
- Other services (for token validation)
- Monitoring

**Egress:**
- PostgreSQL (user credentials)
- Redis (session storage)
- External OAuth providers (Azure AD, Google) - HTTPS/443

### GamMatrix Core

**Purpose**: Core gaming engine and game provider integration

**Ingress:**
- API Gateway
- Casino Engine
- Bonus Engine
- Monitoring

**Egress:**
- PostgreSQL (game data)
- Redis (game state caching)
- Kafka (game events)
- Money Matrix (balance checks)
- External game providers (HTTPS/443, HTTP/80)

### API Gateway (Kong)

**Purpose**: Public-facing API gateway and traffic router

**Ingress:**
- Public internet (0.0.0.0/0) on ports 8000, 8443
- Monitoring (metrics/health)

**Egress:**
- All application services
- PostgreSQL (Kong configuration DB)
- Redis (rate limiting data)

## DNS Access

**All namespaces include DNS policy:**
```yaml
egress:
  - to:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: kube-system
      - podSelector:
          matchLabels:
            k8s-app: kube-dns
    ports:
      - protocol: UDP
        port: 53
      - protocol: TCP
        port: 53
```

Required for Kubernetes service discovery and external DNS resolution.

## Deployment

### Apply Policies with Kustomize

```bash
# Dry run to preview changes
kubectl kustomize infrastructure/k8s/base/policies/ --dry-run=client

# Apply to cluster
kubectl apply -k infrastructure/k8s/base/policies/

# Verify policies are created
kubectl get networkpolicies -A

# Check specific policy
kubectl describe networkpolicy money-matrix -n applications
```

### Environment-Specific Overlays

```bash
# Development (may have relaxed policies)
kubectl apply -k infrastructure/k8s/overlays/development/policies/

# Production (strict enforcement)
kubectl apply -k infrastructure/k8s/overlays/production/policies/
```

## Testing Network Policies

### Verify Deny-All Baseline

```bash
# Try to connect from unauthorized pod (should fail)
kubectl run test-pod --rm -it --image=busybox --namespace=applications -- \
  wget -O- http://money-matrix:8080/health

# Expected: Connection timeout (blocked by NetworkPolicy)
```

### Verify Allowed Traffic

```bash
# Test from API Gateway to Money Matrix (should succeed)
kubectl exec -it deployment/api-gateway -n gateway -- \
  curl http://money-matrix.applications:8080/health

# Expected: HTTP 200 OK
```

### Verify Egress Restrictions

```bash
# Test Money Matrix cannot reach public internet (should fail)
kubectl exec -it deployment/money-matrix -n applications -- \
  curl https://google.com

# Expected: Connection timeout (blocked by NetworkPolicy)

# Test Money Matrix can reach PostgreSQL (should succeed)
kubectl exec -it deployment/money-matrix -n applications -- \
  nc -zv postgres.data 5432

# Expected: Connection succeeded
```

## Production Configuration

### Required Updates Before Production

1. **Payment Provider IPs** (`services/money-matrix.yaml`):
   ```yaml
   - to:
       - ipBlock:
           cidr: X.X.X.X/32  # Replace with actual payment gateway IPs
     ports:
       - protocol: TCP
         port: 443
   ```

2. **OAuth Provider IPs** (`services/auth-service.yaml`):
   - Consider restricting to specific Azure AD/Google IP ranges
   - Current config allows all external HTTPS (0.0.0.0/0 except RFC1918)

3. **Game Provider IPs** (`services/gammatrix-core.yaml`):
   - Whitelist specific game provider IP ranges
   - Remove broad internet egress if possible

4. **Audit Logging IPs** (`services/money-matrix-audit-logging.yaml`):
   - Configure Azure Log Analytics workspace IPs
   - Enable centralized audit log collection

### Namespace Label Requirements

Ensure namespaces have correct labels for NetworkPolicy selectors:

```bash
kubectl label namespace applications kubernetes.io/metadata.name=applications
kubectl label namespace gateway kubernetes.io/metadata.name=gateway
kubectl label namespace monitoring kubernetes.io/metadata.name=monitoring
kubectl label namespace kafka kubernetes.io/metadata.name=kafka
kubectl label namespace redis kubernetes.io/metadata.name=redis
kubectl label namespace data kubernetes.io/metadata.name=data
kubectl label namespace kube-system kubernetes.io/metadata.name=kube-system
```

### Pod Label Requirements

Services must have correct labels for policy matching:

```yaml
# Required labels for application services
labels:
  app: <service-name>
  app.kubernetes.io/component: service

# Required labels for infrastructure
labels:
  app: <component>  # kafka, redis, postgres, etc.
```

## Monitoring and Observability

### Enable NetworkPolicy Logging (AKS)

```bash
# Enable Azure Network Policy Manager logs
kubectl apply -f - <<EOF
apiVersion: v1
kind: ConfigMap
metadata:
  name: azure-npm-config
  namespace: kube-system
data:
  networkpolicy-logging: "enabled"
  log-level: "info"
EOF
```

### Prometheus Metrics

Monitor NetworkPolicy enforcement:

```promql
# Network policy drops (if supported by CNI)
sum(rate(networkpolicy_drop_count_total[5m])) by (namespace, pod)

# Connection attempts
sum(rate(networkpolicy_connection_attempts_total[5m])) by (source, destination)
```

### Grafana Dashboard

Import NetworkPolicy dashboard from `docs/monitoring/grafana-networkpolicy.json`

## Troubleshooting

### Connection Failures

```bash
# Check if NetworkPolicy is blocking traffic
kubectl describe networkpolicy <policy-name> -n <namespace>

# Check pod labels match policy selectors
kubectl get pod <pod-name> -n <namespace> --show-labels

# Check namespace labels
kubectl get namespace <namespace> --show-labels

# Verify DNS resolution works
kubectl exec -it <pod-name> -n <namespace> -- nslookup kubernetes.default
```

### Policy Not Applied

```bash
# Check CNI supports NetworkPolicy
kubectl get pods -n kube-system | grep -E 'calico|cilium|azure-npm'

# Verify policy exists
kubectl get networkpolicy -A

# Check for conflicting policies
kubectl get networkpolicy -n <namespace> -o yaml
```

### Money Matrix Cannot Connect to Payment Gateway

1. Verify payment provider IPs are whitelisted
2. Check egress policy allows HTTPS/443
3. Verify DNS resolution works
4. Check service account permissions

## Security Best Practices

1. **Review policies quarterly** - Update IP whitelists as providers change
2. **Audit policy changes** - Use GitOps for all NetworkPolicy modifications
3. **Monitor policy violations** - Alert on unexpected connection attempts
4. **Test in staging** - Verify policies before production deployment
5. **Document exceptions** - Maintain rationale for any broad allow rules

## CNI Compatibility

These policies are tested with:
- **Azure CNI** (AKS) - Full support with Azure Network Policy Manager
- **Calico** - Full support with advanced features
- **Cilium** - Full support with eBPF acceleration
- **Weave Net** - Basic support

**Not supported:**
- kubenet (basic CNI) - NetworkPolicy not enforced

## Additional Resources

- [Kubernetes NetworkPolicy Documentation](https://kubernetes.io/docs/concepts/services-networking/network-policies/)
- [PCI DSS Network Segmentation](https://www.pcisecuritystandards.org/documents/PCI_DSS_v3-2-1.pdf)
- [Azure NetworkPolicy Best Practices](https://learn.microsoft.com/en-us/azure/aks/use-network-policies)
- [NIST Zero Trust Architecture](https://www.nist.gov/publications/zero-trust-architecture)

## Support

For NetworkPolicy issues:
- Internal: #platform-security Slack channel
- External: security@nexusgames.io
- Compliance: compliance@nexusgames.io
