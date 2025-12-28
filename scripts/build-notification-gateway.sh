#!/bin/bash
set -e

# Build and push notification-gateway image
# Usage: ./scripts/build-notification-gateway.sh [tag]

TAG=${1:-staging-$(git rev-parse --short HEAD)}
ACR=nexusgamesstagingacr.azurecr.io
IMAGE_NAME=notification-gateway

echo "Building notification-gateway image: ${ACR}/${IMAGE_NAME}:${TAG}"

# Login to ACR
az acr login --name nexusgamesstagingacr

# Build from root context
docker build \
  -f agents/notification-gateway/Dockerfile \
  -t ${ACR}/${IMAGE_NAME}:${TAG} \
  -t ${ACR}/${IMAGE_NAME}:staging-latest \
  agents/notification-gateway

# Push both tags
docker push ${ACR}/${IMAGE_NAME}:${TAG}
docker push ${ACR}/${IMAGE_NAME}:staging-latest

echo "Successfully pushed ${ACR}/${IMAGE_NAME}:${TAG}"
echo "Successfully pushed ${ACR}/${IMAGE_NAME}:staging-latest"
