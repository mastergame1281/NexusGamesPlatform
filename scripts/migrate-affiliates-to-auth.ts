/**
 * Migration Script: Sync existing affiliates from partner-matrix to auth-service
 *
 * This script migrates existing affiliate records to auth-service while preserving UUIDs.
 * Run this ONCE before switching to centralized auth.
 *
 * Usage:
 *   npx ts-node scripts/migrate-affiliates-to-auth.ts
 *
 * Prerequisites:
 *   - auth-service must be running
 *   - partner-matrix database must be accessible
 *   - INTERNAL_API_KEY must be set
 */

import axios from 'axios';
import { Client } from 'pg';

interface AffiliateRecord {
  id: string;
  code: string;
  contact_email: string;
  company_name: string;
  password_hash: string | null;
  status: string;
  tier_level: number;
  type: string;
  created_at: Date;
}

const config = {
  partnerMatrixDb: {
    host: process.env.PARTNER_MATRIX_DB_HOST || 'localhost',
    port: parseInt(process.env.PARTNER_MATRIX_DB_PORT || '5432'),
    database: process.env.PARTNER_MATRIX_DB_NAME || 'partner_matrix',
    user: process.env.PARTNER_MATRIX_DB_USER || 'postgres',
    password: process.env.PARTNER_MATRIX_DB_PASSWORD || 'postgres',
  },
  authServiceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  internalApiKey: process.env.INTERNAL_API_KEY || 'internal-api-key',
  batchSize: 100,
  dryRun: process.env.DRY_RUN === 'true',
};

async function main() {
  console.log('=== Affiliate Migration to Auth-Service ===');
  console.log(`Auth Service: ${config.authServiceUrl}`);
  console.log(`Dry Run: ${config.dryRun}`);
  console.log('');

  const client = new Client(config.partnerMatrixDb);

  try {
    await client.connect();
    console.log('Connected to partner-matrix database');

    // Get total count
    const countResult = await client.query('SELECT COUNT(*) FROM affiliates');
    const totalAffiliates = parseInt(countResult.rows[0].count);
    console.log(`Total affiliates to migrate: ${totalAffiliates}`);

    let migrated = 0;
    let skipped = 0;
    let failed = 0;
    let offset = 0;

    while (offset < totalAffiliates) {
      // Fetch batch of affiliates
      const result = await client.query<AffiliateRecord>(
        `SELECT id, code, contact_email, company_name, password_hash,
                status, tier_level, type, created_at
         FROM affiliates
         ORDER BY created_at ASC
         LIMIT $1 OFFSET $2`,
        [config.batchSize, offset],
      );

      for (const affiliate of result.rows) {
        try {
          // Check if already exists in auth-service
          const checkResponse = await axios.get(
            `${config.authServiceUrl}/api/v1/internal/users/${affiliate.id}`,
            {
              headers: { 'X-Internal-Api-Key': config.internalApiKey },
              validateStatus: (status) => status < 500,
            },
          );

          if (checkResponse.status === 200) {
            console.log(`  [SKIP] Affiliate ${affiliate.id} already exists in auth-service`);
            skipped++;
            continue;
          }

          // Skip affiliates without password (can't login anyway)
          if (!affiliate.password_hash) {
            console.log(`  [SKIP] Affiliate ${affiliate.id} has no password`);
            skipped++;
            continue;
          }

          // Map status
          const authStatus = mapAffiliateStatus(affiliate.status);

          // Sync to auth-service
          if (!config.dryRun) {
            await axios.post(
              `${config.authServiceUrl}/api/v1/internal/users/sync`,
              {
                id: affiliate.id,
                email: affiliate.contact_email,
                username: affiliate.code, // Use affiliate code as username
                passwordHash: affiliate.password_hash,
                type: 'affiliate',
                status: authStatus,
                tenantId: 'default',
                metadata: {
                  code: affiliate.code,
                  companyName: affiliate.company_name,
                  tierLevel: affiliate.tier_level,
                  affiliateType: affiliate.type,
                  migratedAt: new Date().toISOString(),
                  source: 'partner-matrix-migration',
                },
              },
              {
                headers: { 'X-Internal-Api-Key': config.internalApiKey },
              },
            );
          }

          console.log(`  [OK] Migrated affiliate ${affiliate.id} (${affiliate.contact_email})`);
          migrated++;
        } catch (error: any) {
          console.error(`  [FAIL] Affiliate ${affiliate.id}: ${error.message}`);
          failed++;
        }
      }

      offset += config.batchSize;
      console.log(`Progress: ${Math.min(offset, totalAffiliates)}/${totalAffiliates}`);
    }

    console.log('');
    console.log('=== Migration Complete ===');
    console.log(`Migrated: ${migrated}`);
    console.log(`Skipped:  ${skipped}`);
    console.log(`Failed:   ${failed}`);
    console.log(`Total:    ${totalAffiliates}`);
  } catch (error: any) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

function mapAffiliateStatus(status: string): string {
  switch (status?.toUpperCase()) {
    case 'ACTIVE':
      return 'active';
    case 'PENDING':
      return 'inactive';
    case 'SUSPENDED':
    case 'TERMINATED':
      return 'suspended';
    default:
      return 'active';
  }
}

main().catch(console.error);
