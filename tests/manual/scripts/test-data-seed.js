const { DataSource } = require('typeorm');

const tenantId = 'test-tenant-001';

const ds = new DataSource({
  type: 'postgres',
  host: 'host.docker.internal',
  port: 5432,
  username: 'postgres',
  password: 'postgres',
  database: 'bonus'
});

async function main() {
  await ds.initialize();

  // Get achievement IDs
  const achievements = await ds.query(`SELECT id, rarity FROM achievements WHERE "tenantId" = '${tenantId}' ORDER BY rarity`);
  const commonAch = achievements.find(a => a.rarity === 'COMMON');
  const rareAch = achievements.find(a => a.rarity === 'RARE');
  const epicAch = achievements.find(a => a.rarity === 'EPIC');
  const legendaryAch = achievements.find(a => a.rarity === 'LEGENDARY');

  // Get leaderboard IDs
  const leaderboards = await ds.query(`SELECT id, type FROM leaderboards WHERE "tenantId" = '${tenantId}'`);
  const dailyLB = leaderboards.find(lb => lb.type === 'DAILY');
  const weeklyLB = leaderboards.find(lb => lb.type === 'WEEKLY');
  const monthlyLB = leaderboards.find(lb => lb.type === 'MONTHLY');

  // Get loyalty tier IDs
  const tiers = await ds.query(`SELECT id, name FROM loyalty_tiers WHERE "tenantId" = '${tenantId}' ORDER BY level`);
  const bronzeTier = tiers.find(t => t.name === 'Bronze');
  const silverTier = tiers.find(t => t.name === 'Silver');
  const goldTier = tiers.find(t => t.name === 'Gold');
  const platinumTier = tiers.find(t => t.name === 'Platinum');

  // Create Player Achievements
  await ds.query(`
    INSERT INTO player_achievements ("playerId", "tenantId", "achievementId", progress, "isCompleted", "completedAt", "createdAt")
    VALUES
      ('test-player-001', '${tenantId}', '${commonAch.id}', 1, true, NOW(), NOW()),
      ('test-player-002', '${tenantId}', '${commonAch.id}', 1, true, NOW(), NOW()),
      ('test-player-002', '${tenantId}', '${rareAch.id}', 5000, false, NULL, NOW()),
      ('test-player-003', '${tenantId}', '${commonAch.id}', 1, true, NOW(), NOW()),
      ('test-player-003', '${tenantId}', '${rareAch.id}', 10000, true, NOW(), NOW()),
      ('test-player-003', '${tenantId}', '${epicAch.id}', 8, false, NULL, NOW()),
      ('test-player-006', '${tenantId}', '${commonAch.id}', 1, true, NOW(), NOW()),
      ('test-player-006', '${tenantId}', '${rareAch.id}', 10000, true, NOW(), NOW()),
      ('test-player-006', '${tenantId}', '${epicAch.id}', 10, true, NOW(), NOW()),
      ('test-player-006', '${tenantId}', '${legendaryAch.id}', 100, true, NOW(), NOW())
    ON CONFLICT DO NOTHING
  `);
  console.log('✅ Created player achievements (all rarities)');

  // Create Leaderboard Entries
  const createLeaderboardEntries = async (lbId, entries) => {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      await ds.query(`
        INSERT INTO leaderboard_entries ("leaderboardId", "playerId", "playerName", score, rank, "createdAt", "updatedAt")
        VALUES ('${lbId}', '${entry.playerId}', '${entry.name}', ${entry.score}, ${i + 1}, NOW(), NOW())
        ON CONFLICT DO NOTHING
      `);
    }
  };

  // Daily Leaderboard
  await createLeaderboardEntries(dailyLB.id, [
    { playerId: 'test-player-006', name: 'Player 6', score: 50000 },
    { playerId: 'test-player-005', name: 'Player 5', score: 45000 },
    { playerId: 'test-player-004', name: 'Player 4', score: 40000 },
    { playerId: 'test-player-003', name: 'Player 3', score: 40000 }, // TIE
    { playerId: 'test-player-002', name: 'Player 2', score: 30000 },
    { playerId: 'test-player-001', name: 'Player 1', score: 25000 }
  ]);
  console.log('✅ Created daily leaderboard (with tie scenario)');

  // Weekly Leaderboard
  await createLeaderboardEntries(weeklyLB.id, [
    { playerId: 'test-player-004', name: 'Player 4', score: 150 },
    { playerId: 'test-player-006', name: 'Player 6', score: 140 },
    { playerId: 'test-player-003', name: 'Player 3', score: 120 },
    { playerId: 'test-player-005', name: 'Player 5', score: 100 },
    { playerId: 'test-player-002', name: 'Player 2', score: 80 }
  ]);
  console.log('✅ Created weekly leaderboard');

  // Monthly Leaderboard
  await createLeaderboardEntries(monthlyLB.id, [
    { playerId: 'test-player-006', name: 'Player 6', score: 1000000 },
    { playerId: 'test-player-005', name: 'Player 5', score: 500000 },
    { playerId: 'test-player-004', name: 'Player 4', score: 200000 },
    { playerId: 'test-player-003', name: 'Player 3', score: 50000 },
    { playerId: 'test-player-002', name: 'Player 2', score: 15000 },
    { playerId: 'test-player-001', name: 'Player 1', score: 500 }
  ]);
  console.log('✅ Created monthly leaderboard');

  // Create Player Loyalty
  await ds.query(`
    INSERT INTO player_loyalty ("playerId", "tenantId", "tierId", "loyaltyPoints", "lifetimePoints", "cashbackEarned", "cashbackRedeemed", "createdAt", "updatedAt")
    VALUES
      ('test-player-001', '${tenantId}', '${bronzeTier.id}', 500, 500, 2.5, 0, NOW(), NOW()),
      ('test-player-002', '${tenantId}', '${silverTier.id}', 15000, 15000, 150, 50, NOW(), NOW()),
      ('test-player-003', '${tenantId}', '${goldTier.id}', 75000, 75000, 1500, 500, NOW(), NOW()),
      ('test-player-004', '${tenantId}', '${platinumTier.id}', 250000, 250000, 7500, 2000, NOW(), NOW())
    ON CONFLICT DO NOTHING
  `);
  console.log('✅ Created player loyalty (Bronze → Platinum)');

  await ds.destroy();
  console.log('\n✅ All player test data created successfully!');
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
