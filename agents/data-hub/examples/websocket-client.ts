/**
 * Example WebSocket client
 */

import WebSocket from 'ws';

const WS_URL = 'ws://localhost:3001';

function createClient() {
  const ws = new WebSocket(WS_URL);

  ws.on('open', () => {
    console.log('✓ Connected to WebSocket server');

    // Subscribe to topics
    ws.send(JSON.stringify({
      type: 'subscribe',
      topics: ['game-events', 'transactions', 'metrics'],
    }));

    // Filter by specific player
    ws.send(JSON.stringify({
      type: 'filter',
      playerId: 'player-123',
    }));
  });

  ws.on('message', (data: string) => {
    const message = JSON.parse(data.toString());

    switch (message.type) {
      case 'connected':
        console.log('Connected with client ID:', message.clientId);
        break;

      case 'subscribed':
        console.log('Subscribed to topics:', message.topics);
        break;

      case 'event':
        console.log(`\n[${message.topic}] Event received:`);
        console.log(JSON.stringify(message.data, null, 2));
        break;

      default:
        console.log('Unknown message type:', message.type);
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('✗ Disconnected from WebSocket server');
    console.log('Reconnecting in 5 seconds...');
    setTimeout(createClient, 5000);
  });

  return ws;
}

// Start client
const client = createClient();

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down...');
  client.close();
  process.exit(0);
});
