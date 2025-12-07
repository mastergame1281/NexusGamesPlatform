# Test Prompt: Bonus System & Kafka Event Streaming

## Objective
Verify that the bonus-engine and Kafka event streaming are working correctly in the staging environment. This includes testing bonus template management, bonus claiming, wagering requirements, and event-driven communication between services.

## Prerequisites
- All services running in Kubernetes cluster (applications namespace)
- Port forwards active:
  - auth-service: 3000
  - gammatrix-core: 8001
  - bonus-engine: 8004
  - money-matrix: 3005
- Kafka running in messaging namespace
- Valid player account with wallet

## Test Flow

### Phase 1: Setup & Authentication

```bash
# 1.1 Register a test player (or use existing)
curl -s -X POST "http://localhost:8001/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "bonustest_'$(date +%s)'@test.com",
    "password": "Test123!@#",
    "username": "bonustest_'$(date +%s)'",
    "currency": "IDR",
    "country": "ID"
  }' | python -m json.tool

# 1.2 Login and save token
TOKEN=$(curl -s -X POST "http://localhost:8001/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "YOUR_TEST_EMAIL",
    "password": "Test123!@#"
  }' | python -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")

echo "Token: $TOKEN"

# 1.3 Get player ID
curl -s -X GET "http://localhost:8001/api/v1/auth/me" \
  -H "Authorization: Bearer $TOKEN" | python -m json.tool
```

### Phase 2: Bonus Template Management (Admin)

```bash
# 2.1 List all bonus templates
curl -s -X GET "http://localhost:8004/api/v1/bonuses/templates" \
  -H "Authorization: Bearer $TOKEN" | python -m json.tool

# 2.2 Create a new bonus template (requires admin token)
curl -s -X POST "http://localhost:8004/api/v1/bonuses/templates" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Kafka Test Bonus",
    "type": "DEPOSIT",
    "bonusAmount": 50000,
    "wageringRequirement": 5,
    "minDeposit": 100000,
    "maxBonus": 500000,
    "validDays": 7,
    "status": "ACTIVE",
    "description": "Test bonus for Kafka event verification"
  }' | python -m json.tool
```

### Phase 3: Kafka Event Testing - Player Registration

```bash
# 3.1 Check Kafka is receiving player.registered events
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic player.registered \
  --from-beginning \
  --max-messages 5

# 3.2 Register new player and watch for Kafka event
# Terminal 1: Watch Kafka topic
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic player.registered

# Terminal 2: Register player
curl -s -X POST "http://localhost:8001/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "kafkatest_'$(date +%s)'@test.com",
    "password": "Test123!@#",
    "username": "kafkatest_'$(date +%s)'",
    "currency": "IDR"
  }'
```

### Phase 4: Bonus Claiming Flow

```bash
# 4.1 Get available bonuses for player
curl -s -X GET "http://localhost:8004/api/v1/bonuses/available" \
  -H "Authorization: Bearer $TOKEN" | python -m json.tool

# 4.2 Claim a bonus (replace TEMPLATE_ID)
curl -s -X POST "http://localhost:8004/api/v1/bonuses/claim" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": "TEMPLATE_ID"
  }' | python -m json.tool

# 4.3 Check player's active bonuses
curl -s -X GET "http://localhost:8004/api/v1/bonuses/player" \
  -H "Authorization: Bearer $TOKEN" | python -m json.tool
```

### Phase 5: Kafka Event Testing - Bonus Events

```bash
# 5.1 Watch bonus-related Kafka topics
# Topic: bonus.claimed
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic bonus.claimed \
  --from-beginning \
  --max-messages 5

# Topic: bonus.wagering.progress
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic bonus.wagering.progress \
  --from-beginning \
  --max-messages 5

# Topic: bonus.completed
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic bonus.completed \
  --from-beginning \
  --max-messages 5
```

### Phase 6: Wagering Requirement Testing

```bash
# 6.1 Fund wallet for testing (simulate deposit)
WALLET_ID="YOUR_WALLET_ID"
curl -s -X POST "http://localhost:3005/api/v1/internal/wallets/$WALLET_ID/credit" \
  -H "X-Internal-Api-Key: nexusgames-internal-service-key-2024-secure" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 500000,
    "currency": "IDR",
    "reference": "test-deposit-'$(date +%s)'",
    "description": "Test deposit for wagering"
  }' | python -m json.tool

# 6.2 Place bets to progress wagering (via gammatrix-core)
curl -s -X POST "http://localhost:8001/api/v1/unified-betting/action" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "BET",
    "playerId": "PLAYER_ID",
    "gameCode": "test-slot-001",
    "roundId": "wagering-test-'$(date +%s)'",
    "amount": 50000,
    "currency": "IDR"
  }' | python -m json.tool

# 6.3 Check wagering progress
curl -s -X GET "http://localhost:8004/api/v1/bonuses/player" \
  -H "Authorization: Bearer $TOKEN" | python -m json.tool
```

### Phase 7: Kafka Consumer Group Verification

```bash
# 7.1 List all consumer groups
kubectl exec -it kafka-0 -n messaging -- kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --list

# 7.2 Describe bonus-engine consumer group
kubectl exec -it kafka-0 -n messaging -- kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --group bonus-engine-group

# 7.3 Describe gammatrix-core consumer group
kubectl exec -it kafka-0 -n messaging -- kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --group gammatrix-core-group

# 7.4 Describe partner-matrix consumer group
kubectl exec -it kafka-0 -n messaging -- kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --group partner-matrix-group
```

### Phase 8: End-to-End Event Flow Test

```bash
# This tests the complete flow:
# 1. Player deposits → money-matrix publishes deposit.completed
# 2. bonus-engine consumes → awards deposit bonus
# 3. Player bets → gammatrix-core publishes bet.placed
# 4. bonus-engine consumes → updates wagering progress
# 5. Wagering complete → bonus.completed event published

# 8.1 Watch all relevant topics simultaneously (run in separate terminals)
# Terminal 1:
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic deposit.completed

# Terminal 2:
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic bet.placed

# Terminal 3:
kubectl exec -it kafka-0 -n messaging -- kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic bonus.wagering.progress

# 8.2 Execute deposit
curl -s -X POST "http://localhost:3005/api/v1/payments/deposit" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 200000,
    "currency": "IDR",
    "paymentMethodId": "PAYMENT_METHOD_ID",
    "walletId": "WALLET_ID"
  }'

# 8.3 Execute bet
curl -s -X POST "http://localhost:8001/api/v1/unified-betting/action" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "BET",
    "playerId": "PLAYER_ID",
    "gameCode": "test-slot-001",
    "roundId": "e2e-test-'$(date +%s)'",
    "amount": 25000,
    "currency": "IDR"
  }'
```

## Expected Results

### Kafka Topics Should Show:
| Topic | Event | Published By | Consumed By |
|-------|-------|--------------|-------------|
| player.registered | Player registration | gammatrix-core | partner-matrix, bonus-engine |
| deposit.completed | Deposit success | money-matrix | bonus-engine |
| bet.placed | Bet action | gammatrix-core | bonus-engine |
| bonus.claimed | Bonus claimed | bonus-engine | notification-gateway |
| bonus.wagering.progress | Wagering update | bonus-engine | - |
| bonus.completed | Wagering complete | bonus-engine | money-matrix |

### Bonus System Should:
1. List available templates
2. Allow claiming eligible bonuses
3. Track wagering progress on bets
4. Complete bonus when wagering met
5. Credit bonus winnings to wallet

### Consumer Groups Should Show:
- No significant lag (LAG column near 0)
- Active members for each service
- Partitions assigned correctly

## Troubleshooting

### Kafka Not Receiving Events
```bash
# Check Kafka pod status
kubectl get pods -n messaging

# Check Kafka logs
kubectl logs kafka-0 -n messaging --tail=100

# Verify topic exists
kubectl exec -it kafka-0 -n messaging -- kafka-topics.sh \
  --bootstrap-server localhost:9092 \
  --list
```

### Bonus-Engine Not Consuming
```bash
# Check bonus-engine logs
kubectl logs -l app=bonus-engine -n applications --tail=100

# Verify Kafka connection in bonus-engine
kubectl exec -it $(kubectl get pod -l app=bonus-engine -n applications -o jsonpath='{.items[0].metadata.name}') \
  -n applications -- env | grep KAFKA
```

### Consumer Lag Building Up
```bash
# Check consumer group lag
kubectl exec -it kafka-0 -n messaging -- kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --group bonus-engine-group

# If lag > 1000, consider scaling consumers or checking processing errors
```

## Success Criteria

- [ ] All Kafka topics receiving events
- [ ] Consumer groups have active members
- [ ] Consumer lag < 100 for all groups
- [ ] Bonus templates listable
- [ ] Bonus claiming works
- [ ] Wagering progress updates on bets
- [ ] End-to-end flow completes without errors
