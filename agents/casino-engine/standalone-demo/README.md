# Casino Engine - Standalone Demo

Simplified demo that runs without Docker or complex setup.

## Quick Start

```bash
cd standalone-demo
npm install
npm start
```

Server runs at http://localhost:3000

## Test APIs

```bash
# Get all games
curl http://localhost:3000/games

# Get featured games
curl http://localhost:3000/games/featured

# Get specific game
curl http://localhost:3000/games/1

# Launch game session
curl -X POST http://localhost:3000/sessions/launch \
  -H "Content-Type: application/json" \
  -d '{"gameId":"1","playerId":"player123","currency":"USD"}'
```

## Features

- In-memory SQLite database
- 5 sample games
- Game catalog API
- Session launching
- No external dependencies needed

This demonstrates the core concepts. For full microservices, use Docker setup.
