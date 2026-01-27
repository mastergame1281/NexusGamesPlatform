# Frontend Deployment to Linode LKE Design

**Date:** 2026-01-27
**Status:** Approved
**Author:** Platform Team

---

## Executive Summary

Deploy 7 frontend applications to Linode LKE cluster, isolated from backend services in `applications` namespace. Use existing ACR images with ArgoCD GitOps for deployment management.

### Key Decisions

| Aspect | Decision |
|--------|----------|
| Namespace | `frontend` (isolated from `applications`) |
| Isolation | NetworkPolicy + ResourceQuota |
| Node Strategy | Shared nodes with soft separation (upgrade later if needed) |
| Ingress | nginx-ingress with cert-manager TLS |
| GitOps | ArgoCD ApplicationSet |
| Images | Pull from existing ACR (nexusgamesprodacr.azurecr.io) |
| CI/CD | Keep existing GitHub Actions, update later for LKE |

---

## Deployment Inventory

| Deployment | ACR Image | Replicas | Port | Domain |
|------------|-----------|----------|------|--------|
| playerportal-goldplay | playerportal-goldplay | 2 | 3000 | goldplay.net |
| playerportal-jb007 | playerportal-jb007 | 2 | 3000 | jb007.live |
| adminportal-goldplay | adminportal-goldplay | 1 | 8080 | goldplay.backoffice.nexusgames.xyz |
| adminportal-jb007 | adminportal-jb007 | 1 | 8080 | jb007.backoffice.nexusgames.xyz |
| adminportal-superadmin | adminportal-superadmin | 1 | 8080 | backoffice.nexusgames.xyz |
| affiliateportal-goldplay | affiliateportal-goldplay | 1 | 8080 | affiliates.goldplay.net |
| affiliateportal-jb007 | affiliateportal-jb007 | 1 | 8080 | affiliates.jb007.live |

**Total: 7 deployments, 9 pods**

---

## Architecture

```
                         Cloudflare (DNS + CDN)
                                  │
                                  ▼
                      Linode NodeBalancer
                                  │
                                  ▼
                         nginx-ingress
                                  │
            ┌─────────────────────┼─────────────────────┐
            │                     │                     │
            ▼                     ▼                     ▼
    ┌───────────────┐    ┌───────────────┐    ┌───────────────┐
    │ frontend NS   │    │ applications  │    │ kong NS       │
    │               │    │ NS (backend)  │    │ (API gateway) │
    │ - player      │    │               │    │               │
    │ - admin       │ ──X── (blocked)    │    │               │
    │ - affiliate   │    │               │    │               │
    └───────────────┘    └───────────────┘    └───────────────┘
            │                                        │
            └──────── API calls via Kong ────────────┘
```

---

## Namespace & Isolation

### Namespace
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: frontend
  labels:
    name: frontend
    isolation: strict
```

### ResourceQuota
```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: frontend-quota
  namespace: frontend
spec:
  hard:
    requests.cpu: "500m"
    requests.memory: 1Gi
    limits.cpu: "1"
    limits.memory: 2Gi
    pods: "20"
```

### NetworkPolicy
```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: frontend-isolation
  namespace: frontend
spec:
  podSelector: {}
  policyTypes:
    - Egress
  egress:
    # Allow DNS
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
      ports:
        - protocol: UDP
          port: 53
    # Allow Kong Gateway (API calls)
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kong
    # Allow external (Cloudflare, ACR, etc) but block cluster internal
    - to:
        - ipBlock:
            cidr: 0.0.0.0/0
            except:
              - 10.0.0.0/8
              - 192.168.0.0/16
```

---

## Helm Chart Structure

```
infrastructure/helm/nexusgames-frontend/
├── Chart.yaml
├── values.yaml
├── values-linode.yaml
└── templates/
    ├── deployment.yaml
    ├── service.yaml
    ├── ingress.yaml
    └── _helpers.tpl
```

### Per-pod Resources
| App Type | CPU Request | Memory Request |
|----------|-------------|----------------|
| playerportal | 25m | 64Mi |
| adminportal | 25m | 64Mi |
| affiliateportal | 25m | 64Mi |

---

## Ingress Configuration

All ingress rules use:
- `kubernetes.io/ingress.class: nginx`
- `cert-manager.io/cluster-issuer: letsencrypt-prod`

| Domain | Service | Port | TLS Secret |
|--------|---------|------|------------|
| goldplay.net | playerportal-goldplay | 3000 | goldplay-net-tls |
| jb007.live | playerportal-jb007 | 3000 | jb007-live-tls |
| goldplay.backoffice.nexusgames.xyz | adminportal-goldplay | 8080 | backoffice-goldplay-tls |
| jb007.backoffice.nexusgames.xyz | adminportal-jb007 | 8080 | backoffice-jb007-tls |
| backoffice.nexusgames.xyz | adminportal-superadmin | 8080 | backoffice-tls |
| affiliates.goldplay.net | affiliateportal-goldplay | 8080 | affiliates-goldplay-tls |
| affiliates.jb007.live | affiliateportal-jb007 | 8080 | affiliates-jb007-tls |

---

## ArgoCD ApplicationSet

Single ApplicationSet manages all 7 frontend apps with:
- Automated sync with prune and self-heal
- Image tags specified per app
- Namespace: `frontend`

---

## DNS Changes (Cloudflare)

| Domain | Type | Value |
|--------|------|-------|
| goldplay.net | A/CNAME | Linode NodeBalancer IP |
| jb007.live | A/CNAME | Linode NodeBalancer IP |
| *.backoffice.nexusgames.xyz | CNAME | Linode NodeBalancer |
| affiliates.goldplay.net | CNAME | Linode NodeBalancer |
| affiliates.jb007.live | CNAME | Linode NodeBalancer |

---

## Implementation Order

1. Create `frontend` namespace with ResourceQuota & NetworkPolicy
2. Copy `acr-pull-secret` to `frontend` namespace
3. Create Helm chart (`nexusgames-frontend`)
4. Apply ArgoCD ApplicationSet
5. Verify all 7 apps deploy and sync
6. Update DNS in Cloudflare
7. Verify TLS certificates provision
8. Test all domains

---

## Future Improvements

- [ ] Update GitHub Actions to deploy to LKE after ACR push
- [ ] Add ArgoCD Image Updater for automatic deployments
- [ ] Add dedicated node pool if resource contention occurs
- [ ] Add HPA for player portals during high traffic

---

**Document Version:** 1.0
**Last Updated:** 2026-01-27
