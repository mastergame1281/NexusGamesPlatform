#!/bin/bash
# Apply production security contexts to all NexusGamesPlatform deployments
# Usage: ./apply-security-contexts.sh

NAMESPACE="applications"
DEPLOYMENTS=(
  "partner-matrix-nexusgames-service"
  "gammatrix-core-nexusgames-service"
  "money-matrix-nexusgames-service"
  "auth-nexusgames-service"
  "notification-gateway-nexusgames-service"
  "white-label-engine-nexusgames-service"
  "bonus-engine-nexusgames-service"
  "compliance-engine-nexusgames-service"
  "odds-matrix-nexusgames-service"
  "analytics-platform-nexusgames-service"
)

for DEPLOY in "${DEPLOYMENTS[@]}"; do
  echo "Patching $DEPLOY..."
  kubectl patch deployment "$DEPLOY" -n "$NAMESPACE" --type=strategic -p '{
    "spec": {
      "template": {
        "spec": {
          "securityContext": {
            "runAsNonRoot": true,
            "runAsUser": 1001,
            "runAsGroup": 1001,
            "fsGroup": 1001
          },
          "containers": [{
            "name": "nexusgames-service",
            "securityContext": {
              "allowPrivilegeEscalation": false,
              "capabilities": {
                "drop": ["ALL"]
              }
            }
          }]
        }
      }
    }
  }'
done

echo "Done. Verify with: kubectl get pods -n $NAMESPACE"
