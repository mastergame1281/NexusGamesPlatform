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
    tier_level: 1,
    default_currency: 'USD',
    timezone: 'UTC',
    language: 'en',
    tenant_id: 'test-tenant-1',
  },
  {
    email: 'testaffiliate@nexusgames.com',
    password: 'TestAffiliate123!',
    company_name: 'Test Affiliate Company',
    contact_phone: '+1234567890',
    website: 'https://testaffiliate.com',
    code: 'TESTAFFILIATE001',
    tier_level: 1,
    default_currency: 'USD',
    timezone: 'UTC',
    language: 'en',
    tenant_id: 'test-tenant-2',
  },
  {
    email: 'affiliate2@test.com',
    password: 'Affiliate123!',
    company_name: 'Test Affiliate Company 2',
    contact_phone: '+1234567891',
    website: 'https://affiliate2.com',
    code: 'AFFILIATE002',
    tier_level: 2,
    default_currency: 'USD',
    timezone: 'UTC',
    language: 'en',
    tenant_id: 'test-tenant-3',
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
    console.log('✅ Connected\n');

    console.log('📝 Inserting test affiliates:');
    let count = 0;

    for (const aff of TEST_AFFILIATES) {
      const passwordHash = await bcrypt.hash(aff.password, 10);
      
      try {
        await client.query(
          `INSERT INTO affiliates (
            id, code, type, company_name, contact_email, contact_phone,
            website, status, tier_level, kyc_status, password_hash,
            default_currency, timezone, language, tenant_id,
            created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, 'AFFILIATE', $2, $3, $4,
            $5, 'ACTIVE', $6, 'APPROVED', $7,
            $8, $9, $10, $11,
            CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          )
          ON CONFLICT (contact_email) DO NOTHING`,
          [
            aff.code,
            aff.company_name,
            aff.email,
            aff.contact_phone,
            aff.website,
            aff.tier_level,
            passwordHash,
            aff.default_currency,
            aff.timezone,
            aff.language,
            aff.tenant_id,
          ]
        );
        console.log(`  ✅ ${aff.email}`);
        count++;
      } catch (error: any) {
        if (error.code === '23505') {
          console.log(`  ⏭️  ${aff.email} (already exists)`);
        } else {
          throw error;
        }
      }
    }

    console.log(`\n✅ Inserted: ${count} affiliates\n`);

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

    console.table(result.rows);

    console.log('\n🎉 Seeding complete!');
    console.log('\n📝 Test Credentials for E2E Tests:');
    console.log('   Email: affiliate1@test.com');
    console.log('   Password: Affiliate123!');
    console.log('\n   Email: testaffiliate@nexusgames.com');
    console.log('   Password: TestAffiliate123!');
    console.log('\n   Email: affiliate2@test.com');
    console.log('   Password: Affiliate123!');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

seedAffiliates();
