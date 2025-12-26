import { Client } from 'pg';
import * as bcrypt from 'bcrypt';

const TEST_AFFILIATES = [
  {
    email: 'affiliate1@test.com',
    password: 'Affiliate123!',
    company_name: 'Test Affiliate Company 1',
    contact_phone: '+1234567890',
    website: 'https://affiliate1.com',
    code: 'AFFILIATE001',
  },
  {
    email: 'testaffiliate@nexusgames.com',
    password: 'TestAffiliate123!',
    company_name: 'Test Affiliate Company',
    contact_phone: '+1234567890',
    website: 'https://testaffiliate.com',
    code: 'TESTAFFILIATE001',
  },
  {
    email: 'affiliate2@test.com',
    password: 'Affiliate123!',
    company_name: 'Test Affiliate Company 2',
    contact_phone: '+1234567891',
    website: 'https://affiliate2.com',
    code: 'AFFILIATE002',
  },
];

const dbConfig = {
  host: 'nexusgames-staging-psql.postgres.database.azure.com',
  port: 5432,
  database: 'partnermatrix',
  user: 'pgadmin',
  password: 'NexusGames2024',
  ssl: { rejectUnauthorized: false },
};

async function seedAffiliates() {
  const client = new Client(dbConfig);

  try {
    console.log('🌱 Connecting to partnermatrix database...');
    await client.connect();
    console.log('✅ Connected to partnermatrix\n');

    console.log('📝 Inserting test affiliates:');
    let inserted = 0;

    for (const aff of TEST_AFFILIATES) {
      const passwordHash = await bcrypt.hash(aff.password, 10);

      try {
        // Check if email already exists
        const existing = await client.query(
          'SELECT id FROM affiliates WHERE contact_email = $1',
          [aff.email]
        );

        if (existing.rows.length > 0) {
          console.log(`  ⏭️  ${aff.email} (already exists)`);
          continue;
        }

        await client.query(
          `INSERT INTO affiliates (
            id, code, type, company_name, contact_email, contact_phone,
            website, status, tier_level, kyc_status, password_hash,
            default_currency, timezone, language, tenant_id,
            created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, 'AFFILIATE', $2, $3, $4,
            $5, 'ACTIVE', 1, 'APPROVED', $6,
            'USD', 'UTC', 'en', $7,
            CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          )`,
          [
            aff.code,
            aff.company_name,
            aff.email,
            aff.contact_phone,
            aff.website,
            passwordHash,
            'test-tenant',
          ]
        );
        console.log(`  ✅ ${aff.email}`);
        inserted++;
      } catch (error: any) {
        console.log(`  ⚠️  ${aff.email} - Error: ${error.message}`);
      }
    }

    console.log(`\n✅ Created: ${inserted} new affiliates\n`);

    // Verify
    console.log('🔍 Verification:');
    const result = await client.query(
      `SELECT contact_email, company_name, code, status FROM affiliates
       WHERE contact_email IN ($1, $2, $3)
       ORDER BY created_at DESC`,
      [
        'affiliate1@test.com',
        'testaffiliate@nexusgames.com',
        'affiliate2@test.com',
      ]
    );

    if (result.rows.length > 0) {
      console.table(result.rows);
    } else {
      console.log('No matching records found');
    }

    console.log('\n🎉 Seeding complete!');
    console.log('\n📝 Test Credentials for E2E Tests:');
    for (const aff of TEST_AFFILIATES) {
      console.log(`\n   Email: ${aff.email}`);
      console.log(`   Password: ${aff.password}`);
    }
  } catch (error) {
    console.error('❌ Fatal Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

seedAffiliates();
