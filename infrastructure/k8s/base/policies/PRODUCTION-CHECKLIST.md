# Production Deployment Checklist

Complete this checklist before deploying NetworkPolicies to production.

## Pre-Deployment Validation

### 1. CNI Support Verification

- [ ] Verify CNI plugin supports NetworkPolicy
  ```bash
  kubectl get pods -n kube-system | grep -E 'calico|cilium|azure-npm|weave'
  ```
- [ ] Confirm NetworkPolicy enforcement is enabled
- [ ] Check CNI version compatibility (AKS: Azure CNI 1.4+, EKS: Calico 3.x+, GKE: Network Policy enabled)

### 2. Namespace Label Configuration

- [ ] Label all namespaces for policy selectors:
  ```bash
  kubectl label namespace applications kubernetes.io/metadata.name=applications --overwrite
  kubectl label namespace gateway kubernetes.io/metadata.name=gateway --overwrite
  kubectl label namespace monitoring kubernetes.io/metadata.name=monitoring --overwrite
  kubectl label namespace kafka kubernetes.io/metadata.name=kafka --overwrite
  kubectl label namespace redis kubernetes.io/metadata.name=redis --overwrite
  kubectl label namespace data kubernetes.io/metadata.name=data --overwrite
  kubectl label namespace kube-system kubernetes.io/metadata.name=kube-system --overwrite
  ```

### 3. Pod Label Verification

- [ ] Verify all application pods have required labels:
  ```bash
  kubectl get pods -n applications --show-labels | grep "app.kubernetes.io/component=service"
  ```
- [ ] Ensure money-matrix has PCI compliance labels:
  ```bash
  kubectl get deployment money-matrix -n applications -o yaml | grep -A2 "labels:"
  ```
- [ ] Verify infrastructure components have correct app labels

### 4. IP Whitelist Configuration

#### Money Matrix Payment Providers

- [ ] Update `services/money-matrix.yaml` with actual payment gateway IPs:
  - [ ] Stripe webhook IPs: `X.X.X.X/32`
  - [ ] PayPal IPN IPs: `X.X.X.X/32`
  - [ ] Payment provider API IPs: `X.X.X.X/32`
  - [ ] Backup payment gateway IPs: `X.X.X.X/32`

**Current placeholder IPs to replace:**
```yaml
- ipBlock:
    cidr: 54.187.174.169/32  # REPLACE WITH ACTUAL IPs
```

#### Auth Service OAuth Providers

- [ ] Update `services/auth-service.yaml` with OAuth provider IPs:
  - [ ] Azure AD IP ranges
  - [ ] Google OAuth IP ranges
  - [ ] Social login provider IPs

**Current config (may be too broad):**
```yaml
- ipBlock:
    cidr: 0.0.0.0/0  # NARROW THIS IN PRODUCTION
```

#### GamMatrix Core Game Providers

- [ ] Update `services/gammatrix-core.yaml` with game provider IPs:
  - [ ] Evolution Gaming API IPs
  - [ ] Pragmatic Play IPs
  - [ ] NetEnt integration IPs
  - [ ] Other game aggregator IPs

#### Audit Logging

- [ ] Update `services/money-matrix-audit-logging.yaml` with Azure Log Analytics IPs:
  - [ ] Log Analytics workspace IP: `X.X.X.X/XX`
  - [ ] Event Hub ingestion IPs: `X.X.X.X/XX`

### 5. Database Instance Labels

- [ ] Verify PostgreSQL instances have correct labels:
  ```bash
  # Money Matrix dedicated DB
  kubectl label pod postgres-money-matrix-0 -n data instance=money-matrix-db --overwrite

  # Kong configuration DB
  kubectl label pod postgres-kong-0 -n data instance=kong-db --overwrite
  ```

## Deployment Process

### Phase 1: Validation (Development/Staging)

- [ ] Run validation script:
  ```bash
  cd infrastructure/k8s/base/policies
  chmod +x validate-policies.sh
  ./validate-policies.sh
  ```
- [ ] Fix all validation errors
- [ ] Review all warnings

### Phase 2: Dry Run (Staging)

- [ ] Apply to staging with dry-run:
  ```bash
  kubectl apply -k infrastructure/k8s/base/policies/ --dry-run=server
  ```
- [ ] Review generated policies:
  ```bash
  kubectl kustomize infrastructure/k8s/base/policies/ | less
  ```
- [ ] Verify policy count matches expectations

### Phase 3: Gradual Rollout (Production)

#### Step 1: Deploy Default Deny (Non-Critical Namespaces)

- [ ] Apply default deny to monitoring namespace first:
  ```bash
  kubectl apply -f infrastructure/k8s/base/policies/default-deny.yaml \
    --namespace=monitoring
  ```
- [ ] Verify monitoring still works
- [ ] Wait 15 minutes, monitor for issues

#### Step 2: Deploy Namespace Policies

- [ ] Apply namespace policies one at a time:
  ```bash
  kubectl apply -f infrastructure/k8s/base/policies/namespaces/kafka.yaml
  ```
- [ ] Test connectivity after each namespace
- [ ] Monitor application logs for connection failures

#### Step 3: Deploy Non-Critical Service Policies

- [ ] Apply policies for non-financial services:
  ```bash
  kubectl apply -f infrastructure/k8s/base/policies/services/auth-service.yaml
  kubectl apply -f infrastructure/k8s/base/policies/services/gammatrix-core.yaml
  ```
- [ ] Run smoke tests
- [ ] Verify no degradation

#### Step 4: Deploy Critical Financial Services (Change Window)

- [ ] **Schedule maintenance window**
- [ ] Notify stakeholders of deployment
- [ ] Apply Money Matrix policies:
  ```bash
  kubectl apply -f infrastructure/k8s/base/policies/services/money-matrix.yaml
  ```
- [ ] **Immediately test payment flows**
- [ ] Monitor for 30 minutes before proceeding

#### Step 5: Deploy Gateway Policies

- [ ] Apply API Gateway policies (last step):
  ```bash
  kubectl apply -f infrastructure/k8s/base/policies/services/api-gateway.yaml
  kubectl apply -f infrastructure/k8s/base/policies/namespaces/gateway.yaml
  ```
- [ ] Test public API endpoints
- [ ] Monitor request success rates

### Phase 4: Post-Deployment Testing

- [ ] Run live connectivity tests:
  ```bash
  cd infrastructure/k8s/base/policies
  chmod +x test-policies.sh
  ./test-policies.sh
  ```
- [ ] Verify all tests pass
- [ ] Check application logs for policy violations

## Monitoring and Validation

### Enable NetworkPolicy Logging

#### Azure AKS

- [ ] Enable Azure Network Policy Manager logging:
  ```bash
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

#### Calico

- [ ] Enable Calico policy logging:
  ```bash
  kubectl patch felixconfiguration default --type='merge' \
    -p '{"spec":{"policySyncPathPrefix":"/var/run/nodeagent"}}'
  ```

#### Cilium

- [ ] Enable Cilium policy audit mode:
  ```bash
  kubectl -n kube-system edit cm cilium-config
  # Set: policy-audit-mode: "true"
  ```

### Prometheus Monitoring

- [ ] Deploy NetworkPolicy metrics exporter (if available)
- [ ] Create alerts for policy violations:
  ```yaml
  groups:
    - name: networkpolicy_alerts
      rules:
        - alert: NetworkPolicyDrop
          expr: rate(networkpolicy_drop_count_total[5m]) > 10
          annotations:
            summary: "High rate of NetworkPolicy drops"
  ```

### Grafana Dashboard

- [ ] Import NetworkPolicy dashboard
- [ ] Configure alert channels
- [ ] Set up on-call rotation for policy violations

## PCI DSS Compliance Validation

### Money Matrix Isolation

- [ ] Verify Money Matrix has NO general internet access:
  ```bash
  kubectl exec -n applications deployment/money-matrix -- \
    timeout 5 curl -I https://google.com
  # Should timeout/fail
  ```

- [ ] Verify Money Matrix can ONLY reach whitelisted IPs:
  ```bash
  kubectl exec -n applications deployment/money-matrix -- \
    timeout 5 curl -I https://payment-gateway.example.com
  # Should succeed for whitelisted providers
  ```

- [ ] Test database isolation:
  ```bash
  kubectl exec -n applications deployment/money-matrix -- \
    nc -zv postgres.data 5432
  # Should succeed only to money-matrix-db instance
  ```

### Audit Logging

- [ ] Verify audit logs are reaching SIEM:
  ```bash
  kubectl logs -n applications deployment/money-matrix | grep "AUDIT"
  ```
- [ ] Confirm log retention policy (PCI requires 1 year)
- [ ] Test log tamper detection

### Network Segmentation

- [ ] Document network segmentation for PCI audit:
  - [ ] Cardholder Data Environment (CDE) components identified
  - [ ] Network diagram updated with policy boundaries
  - [ ] Data flow diagrams show policy enforcement points

## Rollback Plan

### Preparation

- [ ] Backup current NetworkPolicies:
  ```bash
  kubectl get networkpolicies -A -o yaml > networkpolicies-backup.yaml
  ```
- [ ] Document rollback procedures
- [ ] Identify rollback decision makers

### Rollback Triggers

- [ ] Payment processing failures > 1%
- [ ] API error rate increase > 5%
- [ ] User login failures > 2%
- [ ] Critical service unavailability
- [ ] PCI audit findings

### Rollback Procedure

1. [ ] Remove service-specific policies:
   ```bash
   kubectl delete -k infrastructure/k8s/base/policies/services/
   ```

2. [ ] Remove namespace policies:
   ```bash
   kubectl delete -k infrastructure/k8s/base/policies/namespaces/
   ```

3. [ ] Remove default deny:
   ```bash
   kubectl delete -f infrastructure/k8s/base/policies/default-deny.yaml
   ```

4. [ ] Verify service restoration
5. [ ] Post-mortem analysis

## Post-Deployment

### Documentation

- [ ] Update network architecture diagrams
- [ ] Document policy rationale for audit
- [ ] Create runbook for policy troubleshooting
- [ ] Update disaster recovery procedures

### Training

- [ ] Train operations team on NetworkPolicy troubleshooting
- [ ] Document common issues and resolutions
- [ ] Create escalation procedures

### Continuous Improvement

- [ ] Schedule quarterly policy review
- [ ] Set up automated policy drift detection
- [ ] Create process for policy change requests
- [ ] Integrate policies into CI/CD pipeline

## Sign-Off

- [ ] **Security Lead**: _________________________ Date: _________
- [ ] **DevOps Lead**: _________________________ Date: _________
- [ ] **Compliance Officer**: __________________ Date: _________
- [ ] **CTO/Engineering Manager**: _____________ Date: _________

## Notes

Record any deviations from standard deployment or issues encountered:

```
[Date] [Issue/Deviation] [Resolution] [Sign-off]




```

## Emergency Contacts

- **On-Call DevOps**: +X-XXX-XXX-XXXX
- **Security Team Lead**: +X-XXX-XXX-XXXX
- **Compliance Officer**: +X-XXX-XXX-XXXX
- **CTO**: +X-XXX-XXX-XXXX
