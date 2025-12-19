/**
 * Migration Script: Sync existing players from gammatrix-core to auth-service
 *
 * This script migrates existing player records to auth-service while preserving UUIDs.
 * Run this ONCE before switching to centralized auth.
 *
 * Usage:
 *   npx ts-node scripts/migrate-players-to-auth.ts
 *
 * Prerequisites:
 *   - auth-service must be running
 *   - gammatrix-core database must be accessible
 *   - INTERNAL_API_KEY must be set
 */

import axios from 'axios';
import { Client } from 'pg';

interface PlayerRecord {
  id: string;
  email: string;
  username: string;
  password: string;
  tenant_id: string;
  status: string;
  first_name: string;
  last_name: string;
  country: string;
  currency: string;
  created_at: Date;
}

const config = {
  gammatrixDb: {
    host: process.env.GAMMATRIX_DB_HOST || 'localhost',
    port: parseInt(process.env.GAMMATRIX_DB_PORT || '5432'),
    database: process.env.GAMMATRIX_DB_NAME || 'gammatrix',
    user: process.env.GAMMATRIX_DB_USER || 'postgres',
    password: process.env.GAMMATRIX_DB_PASSWORD || 'postgres',
  },
  authServiceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  internalApiKey: process.env.INTERNAL_API_KEY || 'internal-api-key',
  batchSize: 100,
  dryRun: process.env.DRY_RUN === 'true',
};

async function main() {
  console.log('=== Player Migration to Auth-Service ===');
  console.log(`Auth Service: ${config.authServiceUrl}`);
  console.log(`Dry Run: ${config.dryRun}`);
  console.log('');

  const client = new Client(config.gammatrixDb);

  try {
    await client.connect();
    console.log('Connected to gammatrix database');

    // Get total count
    const countResult = await client.query('SELECT COUNT(*) FROM players WHERE deleted_at IS NULL');
    const totalPlayers = parseInt(countResult.rows[0].count);
    console.log(`Total players to migrate: ${totalPlayers}`);

    let migrated = 0;
    let skipped = 0;
    let failed = 0;
    let offset = 0;

    while (offset < totalPlayers) {
      // Fetch batch of players
      const result = await client.query<PlayerRecord>(
        `SELECT id, email, username, password, tenant_id, status,
                first_name, last_name, country, currency, created_at
         FROM players
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC
         LIMIT $1 OFFSET $2`,
        [config.batchSize, offset],
      );

      for (const player of result.rows) {
        try {
          // Check if already exists in auth-service
          const checkResponse = await axios.get(
            `${config.authServiceUrl}/api/v1/internal/users/${player.id}`,
            {
              headers: { 'X-Internal-Api-Key': config.internalApiKey },
              validateStatus: (status) => status < 500,
            },
          );

          if (checkResponse.status === 200) {
            console.log(`  [SKIP] Player ${player.id} already exists in auth-service`);
            skipped++;
            continue;
          }

          // Map status
          const authStatus = mapPlayerStatus(player.status);

          // Sync to auth-service
          if (!config.dryRun) {
            await axios.post(
              `${config.authServiceUrl}/api/v1/internal/users/sync`,
              {
                id: player.id,
                email: player.email,
                username: player.username,
                passwordHash: player.password, // Already hashed
                type: 'player',
                status: authStatus,
                tenantId: player.tenant_id,
                metadata: {
                  firstName: player.first_name,
                  lastName: player.last_name,
                  country: player.country,
                  currency: player.currency,
                  migratedAt: new Date().toISOString(),
                  source: 'gammatrix-migration',
                },
              },
              {
                headers: { 'X-Internal-Api-Key': config.internalApiKey },
              },
            );
          }

          console.log(`  [OK] Migrated player ${player.id} (${player.email})`);
          migrated++;
        } catch (error: any) {
          console.error(`  [FAIL] Player ${player.id}: ${error.message}`);
          failed++;
        }
      }

      offset += config.batchSize;
      console.log(`Progress: ${Math.min(offset, totalPlayers)}/${totalPlayers}`);
    }

    console.log('');
    console.log('=== Migration Complete ===');
    console.log(`Migrated: ${migrated}`);
    console.log(`Skipped:  ${skipped}`);
    console.log(`Failed:   ${failed}`);
    console.log(`Total:    ${totalPlayers}`);
  } catch (error: any) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

function mapPlayerStatus(status: string): string {
  switch (status?.toUpperCase()) {
    case 'ACTIVE':
      return 'active';
    case 'SUSPENDED':
    case 'SELF_EXCLUDED':
      return 'suspended';
    case 'CLOSED':
    case 'BANNED':
      return 'banned';
    default:
      return 'active';
  }
}

main().catch(console.error);
