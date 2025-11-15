import Fastify from 'fastify';
import cors from '@fastify/cors';
import Database from 'better-sqlite3';

const app = Fastify({ logger: true });
const db = new Database(':memory:');

// Create tables
db.exec(`
  CREATE TABLE games (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provider TEXT,
    type TEXT,
    rtp REAL,
    popularity INTEGER DEFAULT 0
  );

  INSERT INTO games VALUES
    ('1', 'Book of Dead', 'Play''n GO', 'slot', 96.21, 100),
    ('2', 'Starburst', 'NetEnt', 'slot', 96.09, 95),
    ('3', 'Gonzo''s Quest', 'NetEnt', 'slot', 95.97, 90),
    ('4', 'Sweet Bonanza', 'Pragmatic Play', 'slot', 96.51, 85),
    ('5', 'Wolf Gold', 'Pragmatic Play', 'slot', 96.00, 80);
`);

app.register(cors);

// Routes
app.get('/games', async (req, reply) => {
  const games = db.prepare('SELECT * FROM games ORDER BY popularity DESC').all();
  return { games, total: games.length };
});

app.get('/games/featured', async (req, reply) => {
  const games = db.prepare('SELECT * FROM games ORDER BY popularity DESC LIMIT 3').all();
  return games;
});

app.get('/games/:id', async (req: any, reply) => {
  const game = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  return game || { error: 'Game not found' };
});

app.post('/sessions/launch', async (req: any, reply) => {
  const { gameId, playerId, currency } = req.body;
  return {
    sessionId: Math.random().toString(36).substring(7),
    launchUrl: `https://demo.provider.com/game/${gameId}`,
    sessionToken: Math.random().toString(36).substring(7)
  };
});

// Start server
app.listen({ port: 3001, host: '0.0.0.0' }, (err, address) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`
🎰 Casino Engine Demo Running!
================================
API: ${address}

Try these endpoints:
- GET  /games
- GET  /games/featured
- GET  /games/:id
- POST /sessions/launch

Example:
curl ${address}/games/featured
  `);
});
