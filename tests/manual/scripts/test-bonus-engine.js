const jwt = require('jsonwebtoken');

const JWT_SECRET = 'dev-jwt-secret-not-for-production';

// Generate admin token
function generateToken(playerId, tenantId, roles = ['admin']) {
  return jwt.sign(
    {
      sub: playerId,
      tenantId: tenantId,
      roles: roles,
      iat: Math.floor(Date.now() / 1000),
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

// Generate tokens for testing
const adminToken = generateToken('admin-001', 'mmmbet', ['admin', 'operator']);
const playerToken1 = generateToken('player-001', 'mmmbet', ['player']);
const playerToken2 = generateToken('player-002', 'mmmbet', ['player']);
const playerToken3 = generateToken('player-003', 'mmmbet', ['player']);
const playerToken4 = generateToken('player-004', 'mmmbet', ['player']);
const playerToken5 = generateToken('player-005', 'mmmbet', ['player']);
const vipPlayerToken = generateToken('player-vip-001', 'mmmbet', ['player', 'vip']);

console.log('ADMIN_TOKEN=' + adminToken);
console.log('');
console.log('PLAYER1_TOKEN=' + playerToken1);
console.log('PLAYER2_TOKEN=' + playerToken2);
console.log('PLAYER3_TOKEN=' + playerToken3);
console.log('PLAYER4_TOKEN=' + playerToken4);
console.log('PLAYER5_TOKEN=' + playerToken5);
console.log('VIP_PLAYER_TOKEN=' + vipPlayerToken);
