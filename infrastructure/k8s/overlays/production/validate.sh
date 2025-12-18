#!/bin/bash
set -euo pipefail

# Production Configuration Validation Script
# Validates Kustomize configuration before deployment

OVERLAY_PATH="infrastructure/k8s/overlays/production"
ERRORS=0
WARNINGS=0

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() {
    echo -e "${GREEN}[✓]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[!]${NC} $1"
    ((WARNINGS++))
}

log_error() {
    echo -e "${RED}[✗]${NC} $1"
    ((ERRORS++))
}

log_section() {
    echo -e "\n${BLUE}=== $1 ===${NC}"
}

# Check file existence
check_file_exists() {
    if [ -f "$1" ]; then
        log_info "File exists: $1"
        return 0
    else
        log_error "File missing: $1"
        return 1
    fi
}

# Validate Kustomize build
validate_kustomize_build() {
    log_section "Kustomize Build Validation"

    if kubectl kustomize "$OVERLAY_PATH" > /tmp/production-build.yaml 2>/dev/null; then
        log_info "Kustomize build successful"

        # Count resources
        RESOURCE_COUNT=$(grep -c "^kind:" /tmp/production-build.yaml || true)
        log_info "Generated $RESOURCE_COUNT Kubernetes resources"
    else
        log_error "Kustomize build failed"
        return 1
    fi
}

# Validate required files
validate_files() {
    log_section "File Structure Validation"

    local files=(
        "$OVERLAY_PATH/kustomization.yaml"
        "$OVERLAY_PATH/namespace.yaml"
        "$OVERLAY_PATH/patches/replicas.yaml"
        "$OVERLAY_PATH/patches/resources.yaml"
        "$OVERLAY_PATH/patches/hpa.yaml"
        "$OVERLAY_PATH/patches/pdb.yaml"
        "$OVERLAY_PATH/patches/affinity.yaml"
        "$OVERLAY_PATH/patches/env-config.yaml"
        "$OVERLAY_PATH/configmaps/kong-config.yaml"
        "$OVERLAY_PATH/configmaps/app-config.yaml"
        "$OVERLAY_PATH/secrets/external-secrets.yaml"
        "$OVERLAY_PATH/policies/network-policies.yaml"
    )

    for file in "${files[@]}"; do
        check_file_exists "$file"
    done
}

# Validate replica counts
validate_replicas() {
    log_section "High Availability Validation"

    # Check critical services have 3+ replicas
    CRITICAL_SERVICES=("kong-gateway" "gammatrix-core" "auth-service" "money-matrix" "session-service")

    for service in "${CRITICAL_SERVICES[@]}"; do
        REPLICAS=$(grep -A2 "name: $service" "$OVERLAY_PATH/patches/replicas.yaml" | grep "replicas:" | awk '{print $2}')
        if [ -n "$REPLICAS" ]; then
            if [ "$REPLICAS" -ge 3 ]; then
                log_info "$service: $REPLICAS replicas (HA compliant)"
            else
                log_error "$service: $REPLICAS replicas (requires 3+ for HA)"
            fi
        else
            log_warn "$service: No replica configuration found"
        fi
    done
}

# Validate resource limits
validate_resources() {
    log_section "Resource Allocation Validation"

    # Check if resources are defined for all services
    SERVICES=$(grep "name: " "$OVERLAY_PATH/patches/resources.yaml" | grep -v "^#" | awk '{print $2}' | sort -u)

    for service in $SERVICES; do
        # Check CPU requests
        CPU_REQUEST=$(grep -A10 "name: $service" "$OVERLAY_PATH/patches/resources.yaml" | grep "cpu:" | head -1 | awk '{print $2}')
        MEM_REQUEST=$(grep -A10 "name: $service" "$OVERLAY_PATH/patches/resources.yaml" | grep "memory:" | head -1 | awk '{print $2}')

        if [ -n "$CPU_REQUEST" ] && [ -n "$MEM_REQUEST" ]; then
            log_info "$service: CPU=$CPU_REQUEST, Memory=$MEM_REQUEST"
        else
            log_warn "$service: Incomplete resource configuration"
        fi
    done
}

# Validate HPA configuration
validate_hpa() {
    log_section "Autoscaling Validation"

    # Count HPA resources
    HPA_COUNT=$(grep -c "kind: HorizontalPodAutoscaler" "$OVERLAY_PATH/patches/hpa.yaml" || true)
    log_info "Found $HPA_COUNT HPA configurations"

    # Check min/max replicas are reasonable
    MIN_REPLICAS=$(grep "minReplicas:" "$OVERLAY_PATH/patches/hpa.yaml" | awk '{print $2}' | sort -n | head -1)
    MAX_REPLICAS=$(grep "maxReplicas:" "$OVERLAY_PATH/patches/hpa.yaml" | awk '{print $2}' | sort -n | tail -1)

    if [ "$MIN_REPLICAS" -ge 2 ]; then
        log_info "Minimum replicas: $MIN_REPLICAS (HA compliant)"
    else
        log_error "Minimum replicas: $MIN_REPLICAS (too low for production)"
    fi

    log_info "Maximum replicas: $MAX_REPLICAS"
}

# Validate PDB configuration
validate_pdb() {
    log_section "Pod Disruption Budget Validation"

    # Count PDB resources
    PDB_COUNT=$(grep -c "kind: PodDisruptionBudget" "$OVERLAY_PATH/patches/pdb.yaml" || true)
    log_info "Found $PDB_COUNT PDB configurations"

    if [ "$PDB_COUNT" -lt 10 ]; then
        log_warn "Low PDB count - ensure all critical services are covered"
    fi
}

# Validate anti-affinity rules
validate_affinity() {
    log_section "Anti-Affinity Validation"

    # Check for anti-affinity rules
    AFFINITY_COUNT=$(grep -c "podAntiAffinity:" "$OVERLAY_PATH/patches/affinity.yaml" || true)
    log_info "Found $AFFINITY_COUNT anti-affinity rules"

    # Check for zone distribution
    ZONE_AFFINITY=$(grep -c "topology.kubernetes.io/zone" "$OVERLAY_PATH/patches/affinity.yaml" || true)
    if [ "$ZONE_AFFINITY" -gt 0 ]; then
        log_info "Zone distribution configured: $ZONE_AFFINITY rules"
    else
        log_warn "No zone distribution rules found"
    fi
}

# Validate network policies
validate_network_policies() {
    log_section "Network Policy Validation"

    # Count network policies
    NP_COUNT=$(grep -c "kind: NetworkPolicy" "$OVERLAY_PATH/policies/network-policies.yaml" || true)
    log_info "Found $NP_COUNT network policies"

    # Check for default deny
    if grep -q "name: default-deny-ingress" "$OVERLAY_PATH/policies/network-policies.yaml"; then
        log_info "Default deny ingress policy configured"
    else
        log_error "Default deny ingress policy missing (PCI DSS requirement)"
    fi

    if grep -q "name: default-deny-egress" "$OVERLAY_PATH/policies/network-policies.yaml"; then
        log_info "Default deny egress policy configured"
    else
        log_error "Default deny egress policy missing (PCI DSS requirement)"
    fi

    # Check Money Matrix isolation
    if grep -q "name: money-matrix-ingress" "$OVERLAY_PATH/policies/network-policies.yaml"; then
        log_info "Money Matrix network isolation configured (PCI DSS)"
    else
        log_error "Money Matrix network isolation missing (PCI DSS requirement)"
    fi
}

# Validate External Secrets
validate_external_secrets() {
    log_section "External Secrets Validation"

    # Count External Secret resources
    ES_COUNT=$(grep -c "kind: ExternalSecret" "$OVERLAY_PATH/secrets/external-secrets.yaml" || true)
    log_info "Found $ES_COUNT External Secret configurations"

    # Check for critical secrets
    CRITICAL_SECRETS=("postgres-credentials" "jwt-signing-keys" "money-matrix-encryption-keys")

    for secret in "${CRITICAL_SECRETS[@]}"; do
        if grep -q "name: $secret" "$OVERLAY_PATH/secrets/external-secrets.yaml"; then
            log_info "Critical secret configured: $secret"
        else
            log_error "Critical secret missing: $secret"
        fi
    done

    # Check for Azure Key Vault configuration
    if grep -q "azurekv:" "$OVERLAY_PATH/secrets/external-secrets.yaml"; then
        log_info "Azure Key Vault provider configured"
    else
        log_error "Azure Key Vault provider not configured"
    fi

    # Check for placeholder values
    if grep -q "PLACEHOLDER" "$OVERLAY_PATH/secrets/external-secrets.yaml"; then
        log_error "Placeholder values found - update with actual Azure credentials"
    fi
}

# Validate image tags
validate_images() {
    log_section "Container Image Validation"

    # Check for production image tags
    if grep -q "nexusgamesprod.azurecr.io" "$OVERLAY_PATH/kustomization.yaml"; then
        log_info "Production container registry configured"
    else
        log_warn "Staging container registry detected - verify if intentional"
    fi

    # Check for 'latest' tags
    if grep -q "newTag: latest" "$OVERLAY_PATH/kustomization.yaml"; then
        log_error "'latest' tag detected - use pinned versions in production"
    else
        log_info "No 'latest' tags detected"
    fi

    # Check for staging tags
    if grep -q "newTag:.*staging" "$OVERLAY_PATH/kustomization.yaml"; then
        log_warn "Staging tags detected - verify if intentional"
    fi
}

# Validate environment configuration
validate_env_config() {
    log_section "Environment Configuration Validation"

    # Check NODE_ENV
    if grep -q 'value: "production"' "$OVERLAY_PATH/patches/env-config.yaml"; then
        log_info "NODE_ENV set to production"
    else
        log_error "NODE_ENV not set to production"
    fi

    # Check security settings
    SECURITY_FLAGS=("ENABLE_MFA" "ENABLE_KYC_VALIDATION" "ENABLE_AML_SCREENING" "ENABLE_FRAUD_DETECTION")

    for flag in "${SECURITY_FLAGS[@]}"; do
        if grep -q "$flag" "$OVERLAY_PATH/patches/env-config.yaml"; then
            if grep "$flag" "$OVERLAY_PATH/patches/env-config.yaml" | grep -q "true"; then
                log_info "Security flag enabled: $flag"
            else
                log_warn "Security flag disabled: $flag"
            fi
        fi
    done
}

# Validate ConfigMaps
validate_configmaps() {
    log_section "ConfigMap Validation"

    # Check Kong config
    if grep -q "rate-limit.conf" "$OVERLAY_PATH/configmaps/kong-config.yaml"; then
        log_info "Kong rate limiting configured"
    else
        log_warn "Kong rate limiting not configured"
    fi

    # Check security headers
    if grep -q "Strict-Transport-Security" "$OVERLAY_PATH/configmaps/kong-config.yaml"; then
        log_info "HSTS security header configured"
    else
        log_error "HSTS security header missing"
    fi

    # Check CORS configuration
    if grep -q "cors.conf" "$OVERLAY_PATH/configmaps/kong-config.yaml"; then
        log_info "CORS configuration present"
    else
        log_warn "CORS configuration missing"
    fi
}

# PCI DSS compliance checks
validate_pci_compliance() {
    log_section "PCI DSS Compliance Validation"

    local compliance_checks=0
    local compliance_passed=0

    # 1. Network segmentation
    ((compliance_checks++))
    if grep -q "money-matrix-ingress" "$OVERLAY_PATH/policies/network-policies.yaml"; then
        log_info "Network segmentation for financial data: PASS"
        ((compliance_passed++))
    else
        log_error "Network segmentation for financial data: FAIL"
    fi

    # 2. Encryption at rest
    ((compliance_checks++))
    if grep -q "ENCRYPTION_AT_REST" "$OVERLAY_PATH/patches/env-config.yaml"; then
        log_info "Encryption at rest configured: PASS"
        ((compliance_passed++))
    else
        log_error "Encryption at rest not configured: FAIL"
    fi

    # 3. Audit logging
    ((compliance_checks++))
    if grep -q "AUDIT_LOGGING" "$OVERLAY_PATH/patches/env-config.yaml"; then
        log_info "Audit logging enabled: PASS"
        ((compliance_passed++))
    else
        log_error "Audit logging not enabled: FAIL"
    fi

    # 4. Access control
    ((compliance_checks++))
    if grep -q "default-deny" "$OVERLAY_PATH/policies/network-policies.yaml"; then
        log_info "Default deny network policy: PASS"
        ((compliance_passed++))
    else
        log_error "Default deny network policy: FAIL"
    fi

    # 5. TLS/SSL
    ((compliance_checks++))
    if grep -q "DATABASE_SSL" "$OVERLAY_PATH/patches/env-config.yaml"; then
        log_info "Database SSL enabled: PASS"
        ((compliance_passed++))
    else
        log_error "Database SSL not enabled: FAIL"
    fi

    log_info "PCI DSS Compliance: $compliance_passed/$compliance_checks checks passed"

    if [ "$compliance_passed" -lt "$compliance_checks" ]; then
        log_error "PCI DSS compliance requirements not fully met"
    fi
}

# Summary
print_summary() {
    log_section "Validation Summary"

    if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
        echo -e "${GREEN}✓ All validations passed!${NC}"
        echo "Production configuration is ready for deployment."
        return 0
    elif [ $ERRORS -eq 0 ]; then
        echo -e "${YELLOW}⚠ Validation completed with warnings${NC}"
        echo "Errors: $ERRORS"
        echo "Warnings: $WARNINGS"
        echo ""
        echo "Review warnings before deploying to production."
        return 0
    else
        echo -e "${RED}✗ Validation failed${NC}"
        echo "Errors: $ERRORS"
        echo "Warnings: $WARNINGS"
        echo ""
        echo "Fix errors before deploying to production."
        return 1
    fi
}

# Main validation flow
main() {
    echo -e "${BLUE}"
    echo "╔═══════════════════════════════════════════════════════╗"
    echo "║  NexusGames Production Configuration Validator       ║"
    echo "╚═══════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    validate_files
    validate_kustomize_build
    validate_replicas
    validate_resources
    validate_hpa
    validate_pdb
    validate_affinity
    validate_network_policies
    validate_external_secrets
    validate_images
    validate_env_config
    validate_configmaps
    validate_pci_compliance

    echo ""
    print_summary
}

main "$@"
