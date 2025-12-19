#!/bin/bash
# Configure Kong Gateway routes for all microservices

KONG_ADMIN="http://kong-gateway.gateway:8001"

echo "Configuring Kong Gateway routes..."

# BonusEngine
kubectl run kong-cfg-bonus --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=bonus-engine -d url=http://bonus-engine.applications:8004 && \
  curl -s -X POST $KONG_ADMIN/services/bonus-engine/routes -d 'paths[]=/bonus' -d 'strip_path=false'"

# Game Catalog Service (casino-engine)
# Routes /casino/* -> game-catalog:3001/*, stripping /casino prefix
kubectl run kong-cfg-casino --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=game-catalog -d url=http://game-catalog.applications:3001 && \
  curl -s -X POST $KONG_ADMIN/services/game-catalog/routes -d 'paths[]=/casino' -d 'strip_path=true'"

# GamMatrix Core
kubectl run kong-cfg-gamma --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=gammatrix-core -d url=http://gammatrix-core.applications:8001 && \
  curl -s -X POST $KONG_ADMIN/services/gammatrix-core/routes -d 'paths[]=/gammatrix' -d 'strip_path=false'"

# Money Matrix
kubectl run kong-cfg-money --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=money-matrix -d url=http://money-matrix.applications:8005 && \
  curl -s -X POST $KONG_ADMIN/services/money-matrix/routes -d 'paths[]=/money' -d 'strip_path=false'"

# Partner Matrix
kubectl run kong-cfg-partner --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=partner-matrix -d url=http://partner-matrix.applications:8006 && \
  curl -s -X POST $KONG_ADMIN/services/partner-matrix/routes -d 'paths[]=/partner' -d 'strip_path=false'"

# Data Hub
kubectl run kong-cfg-data --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=data-hub -d url=http://data-hub.applications:8007 && \
  curl -s -X POST $KONG_ADMIN/services/data-hub/routes -d 'paths[]=/data' -d 'strip_path=false'"

# GSC Aggregator Integration (seamless wallet callbacks)
# Routes /v1/api/seamless/* -> aggregator-integration:3007/v1/api/seamless/*
kubectl run kong-cfg-aggregator --image=curlimages/curl --rm -i --restart=Never -- \
  sh -c "curl -s -X POST $KONG_ADMIN/services -d name=aggregator-integration -d url=http://aggregator-integration.applications:3007 && \
  curl -s -X POST $KONG_ADMIN/services/aggregator-integration/routes -d 'paths[]=/v1/api/seamless' -d 'strip_path=false'"

echo "Kong routes configured successfully!"
