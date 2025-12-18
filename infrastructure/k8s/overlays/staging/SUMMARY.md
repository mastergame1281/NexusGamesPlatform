# NexusGames Staging Environment - Implementation Summary

## Overview

Complete Kubernetes Kustomize overlay for the NexusGames iGaming platform staging environment. This overlay customizes the base manifests for a cost-optimized, single-replica staging deployment on Azure AKS.

## Created Files

### Core Configuration

**`kustomization.yaml`** - Main Kustomize configuration
- References base manifests from `../../base`
- Includes patches for replicas, resources, and environment config
- Defines image tags (all using `staging-latest` except infrastructure)
- Configures common labels and annotations
- Generates staging-specific ConfigMap

### Patches

**`patches/replicas.yaml`** - Replica Configuration
- Sets all deployments to 1 replica for cost savings
- Covers:
  - Gateway services (Kong, Postgres, Redis)
  - Application services (16 microservices)
  - Messaging services (Kafka, Zookeeper)

**`patches/resources.yaml`** - Resource Limits
- Gateway layer: 250m-1000m CPU, 512Mi-1Gi RAM
- Core services: 150m-500m CPU, 512Mi-1Gi RAM
- Standard services: 100m-400m CPU, 256Mi-512Mi RAM
- Messaging: 100m-1000m CPU, 256Mi-1Gi RAM

**`patches/env-config.yaml`** - Environment Variables
- Sets `NODE_ENV=staging` for all services
- Sets `LOG_LEVEL=info` for debugging
- Configures staging DNS: `api.staging.nexusgames.xyz`

### ConfigMaps

**`configmaps/kong-config.yaml`** - Kong Gateway Configuration
- Defines routes for all microservices
- Configures CORS for `*.staging.nexusgames.xyz`
- Sets up rate limiting (staging-appropriate limits)
- Includes health checks for upstreams

**`configmaps/app-config.yaml`** - Application Configuration
- Environment-wide settings
- Service URLs (internal cluster communication)
- Redis and Kafka connection strings
- Feature flags and session configuration
- Kafka topics configuration

### Secrets Management

**`secrets/external-secrets.yaml`** - Azure Key Vault Integration
- ClusterSecretStore configuration
- ExternalSecret definitions for:
  - Database credentials (GammaMatrix, Money Matrix, Aggregator)
  - JWT secrets (access and refresh tokens)
  - Internal API keys
  - Kong PostgreSQL password
  - Payment provider keys
  - Game provider API keys (Pragmatic, Evolution, NetEnt, etc.)
  - Redis password

### Documentation

**`README.md`** - Complete environment documentation
- Architecture overview
- Configuration details
- Resource allocation breakdown
- Secrets management guide
- Deployment instructions
- ArgoCD integration
- Monitoring and troubleshooting
- Cost optimization notes

**`DEPLOYMENT-GUIDE.md`** - Step-by-step deployment
- Prerequisites and setup
- Detailed deployment steps
- Verification procedures
- Troubleshooting guide
- Scaling instructions
- Update procedures
- Cleanup instructions
- ArgoCD configuration

## Key Features

### Cost Optimization
- **Single replica** for all services (no HA required in staging)
- **Minimal resource requests**: 100m CPU, 256Mi RAM for most services
- **Single Kafka broker**: No replication overhead
- **Redis without persistence**: Ephemeral cache only
- **Estimated cost**: $200-300/month on Azure AKS

### Security
- **External Secrets Operator**: No secrets in Git
- **Azure Key Vault**: Centralized secret management
- **Workload Identity**: Secure Key Vault access
- **Network policies**: Service isolation (from base)
- **RBAC**: Service account permissions (from base)

### Observability
- **Health checks**: All services expose `/health` endpoints
- **Prometheus metrics**: Port 9090 on all services
- **Structured logging**: JSON format, info level
- **Correlation IDs**: Request tracing enabled

### GitOps Ready
- **Declarative configuration**: Everything in Git
- **ArgoCD integration**: Automated sync and self-heal
- **Sync waves**: Ordered deployment of dependencies
- **Prune enabled**: Automatic cleanup of deleted resources

## Deployment Architecture

```
Staging Environment (AKS)
│
├── Gateway Namespace
│   ├── Kong API Gateway (1 replica)
│   ├── Kong PostgreSQL (1 replica)
│   └── Redis Cache (1 replica)
│
├── Applications Namespace
│   ├── Core Agents
│   │   ├── GammaMatrix Core
│   │   ├── Money Matrix
│   │   ├── Partner Matrix
│   │   └── Bonus Engine
│   │
│   ├── Casino Engine
│   │   ├── Game Catalog
│   │   ├── Session Service
│   │   ├── Provider Integration
│   │   ├── Lobby Service
│   │   ├── Free Rounds
│   │   └── Content Service
│   │
│   ├── Data Services
│   │   ├── Data Hub
│   │   ├── Analytics Platform
│   │   └── Compliance Engine
│   │
│   └── Integration
│       ├── Aggregator Integration
│       ├── Odds Matrix
│       └── White Label Engine
│
└── Messaging Namespace
    ├── Kafka (1 broker)
    └── Zookeeper (1 node)
```

## Resource Allocation

### Total Resources (Requested)
- **CPU**: ~3.5 cores
- **Memory**: ~10 GB
- **Pods**: ~20 pods

### Breakdown by Layer
- **Gateway**: 450m CPU, 1.0Gi RAM
- **Applications**: 2.0 CPU, 7.0Gi RAM
- **Messaging**: 350m CPU, 768Mi RAM

## Environment Comparison

| Feature | Development | **Staging** | Production |
|---------|------------|------------|------------|
| Replicas | 1 | **1** | 3+ |
| CPU (per service) | 50m-200m | **100m-500m** | 500m-2000m |
| Memory (per service) | 128Mi-512Mi | **256Mi-1Gi** | 1Gi-4Gi |
| Kafka brokers | 1 | **1** | 3 |
| Redis replicas | 1 | **1** | 3 (HA) |
| Persistent storage | No | **Optional** | Yes |
| Auto-scaling | No | **Manual** | Yes (HPA) |
| Load balancer | No | **Yes** | Yes |
| TLS/SSL | No | **Yes** | Yes |
| External DNS | No | **Yes** | Yes |
| Cost estimate | $50-100 | **$200-300** | $2000-5000 |

## DNS Configuration

All services accessible via staging subdomain:
- **API**: `https://api.staging.nexusgames.xyz`
- **Frontend**: `https://staging.nexusgames.xyz`
- **Admin**: `https://admin.staging.nexusgames.xyz`
- **Wildcard**: `*.staging.nexusgames.xyz`

## Image Tags

All application images use `staging-latest` tag for continuous deployment:
- Automatic updates on push to staging branch
- Rolling updates with zero downtime
- Easy rollback via ArgoCD or kubectl

Infrastructure images use fixed versions:
- Kong: `3.4`
- PostgreSQL: `14-alpine`
- Redis: `7.2-alpine`
- Kafka: `7.5.0`

## Integration Points

### External Services
- **Azure Key Vault**: Secret storage
- **Azure Container Registry**: Image repository
- **Azure PostgreSQL**: Database (flexible server)
- **Azure Monitor**: Logging and metrics (optional)
- **Azure Application Gateway**: Ingress (optional)

### Internal Services
- **Kong Gateway**: API routing and authentication
- **Redis**: Session storage and caching
- **Kafka**: Event streaming
- **PostgreSQL**: Persistent data storage

## Testing Scope

Staging is designed for:
- Integration testing across all services
- End-to-end workflow validation
- Performance testing under load
- Security testing (pen testing, vulnerability scans)
- User acceptance testing (UAT)
- Game provider integration testing
- Payment provider testing (test mode)
- Compliance validation

NOT designed for:
- Production workloads
- High availability testing
- Disaster recovery testing
- Multi-region failover
- Extreme load testing (use dedicated perf env)

## Maintenance

### Regular Tasks
- **Weekly**: Review logs for errors and warnings
- **Weekly**: Check resource usage and optimize
- **Monthly**: Update image tags for security patches
- **Monthly**: Review and rotate secrets
- **Quarterly**: Disaster recovery drill
- **Quarterly**: Cost optimization review

### Updates
1. Update `kustomization.yaml` with new image tags
2. Commit and push to Git
3. ArgoCD automatically syncs (or manual sync)
4. Monitor rollout with `kubectl rollout status`
5. Verify health endpoints
6. Check logs for errors

### Rollback
```bash
# Via kubectl
kubectl rollout undo deployment/<name> -n applications

# Via ArgoCD
argocd app rollback nexusgames-staging <revision>
```

## Success Metrics

Staging environment is successful when:
- All services deploy without errors
- Health checks pass for all pods
- External Secrets sync successfully
- Kong routes all traffic correctly
- Database connections work
- Kafka topics created and accessible
- No CrashLoopBackOff or ImagePullBackOff errors
- Response times < 200ms for API calls
- Resource usage within limits
- Cost stays under $300/month

## Next Steps

1. **Deploy to cluster** following DEPLOYMENT-GUIDE.md
2. **Configure DNS** for staging.nexusgames.xyz
3. **Set up monitoring** with Prometheus/Grafana
4. **Configure logging** with FluentBit/Loki
5. **Set up ArgoCD** for GitOps workflow
6. **Run integration tests** to validate deployment
7. **Document any issues** and update guides
8. **Train team** on deployment procedures

## Support and Troubleshooting

### Common Issues

1. **Pods not starting**: Check secrets are synced from Key Vault
2. **Database connections fail**: Verify database secrets and firewall rules
3. **Kong 503 errors**: Check service endpoints and pod readiness
4. **Image pull errors**: Verify ACR credentials and image tags
5. **Resource constraints**: Scale down replicas or increase node pool

### Getting Help

- **Documentation**: See README.md and DEPLOYMENT-GUIDE.md
- **Logs**: `kubectl logs -n applications <pod-name>`
- **Events**: `kubectl get events -n applications`
- **Status**: `kubectl describe pod <pod-name> -n applications`
- **DevOps Team**: Contact for cluster access issues
- **Platform Team**: Contact for application issues

## Change Log

### Version 1.0.0 (Initial Implementation)
- Created complete staging overlay structure
- Implemented External Secrets integration
- Configured single-replica cost-optimized deployment
- Added comprehensive documentation
- Validated Kustomize build successfully
- Ready for deployment to AKS cluster
