/**
 * Example REST API client
 */

const API_URL = 'http://localhost:3000';

async function publishGameEvent() {
  const event = {
    eventType: 'BET_PLACED',
    playerId: `player-${Math.random().toString(36).substr(2, 9)}`,
    sessionId: `session-${Date.now()}`,
    gameId: 'slots-mega-fortune',
    partnerId: 'partner-001',
    currency: 'USD',
    betAmount: Math.floor(Math.random() * 10000) + 100,
    balance: 50000,
    metadata: {
      gameType: 'slots',
      device: 'mobile',
    },
  };

  const response = await fetch(`${API_URL}/api/events/game`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  });

  const result = await response.json();
  console.log('Game event published:', result);
}

async function publishTransaction() {
  const transaction = {
    transactionId: `txn-${Date.now()}`,
    transactionType: 'BET',
    playerId: 'player-123',
    partnerId: 'partner-001',
    currency: 'USD',
    amount: 1000,
    balanceBefore: 51000,
    balanceAfter: 50000,
    status: 'COMPLETED',
    metadata: {
      gameId: 'slots-mega-fortune',
    },
  };

  const response = await fetch(`${API_URL}/api/events/transaction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  });

  const result = await response.json();
  console.log('Transaction published:', result);
}

async function publishBatch() {
  const events = Array.from({ length: 100 }, (_, i) => ({
    topic: 'game-events',
    key: `player-${i}`,
    data: {
      eventType: 'BET_PLACED',
      playerId: `player-${i}`,
      sessionId: `session-${Date.now()}`,
      gameId: 'slots-mega-fortune',
      partnerId: 'partner-001',
      currency: 'USD',
      betAmount: Math.floor(Math.random() * 10000),
      balance: 50000,
      metadata: {},
    },
  }));

  const response = await fetch(`${API_URL}/api/events/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events }),
  });

  const result = await response.json();
  console.log('Batch published:', result);
}

// Run examples
(async () => {
  await publishGameEvent();
  await publishTransaction();
  await publishBatch();
})();
