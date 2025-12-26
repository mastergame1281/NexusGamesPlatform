/**
 * Direct Database Seeding - Test Affiliates
 * Seeds affiliate test data directly into partnermatrix database
 *
 * Usage: npx ts-node seed-test-affiliates.ts
 */

import { Client } from 'pg';
import * as bcrypt from 'bcrypt';

const TEST_AFFILIATES = [
  {
    email: 'affiliate1@test.com',
    password: 'Affiliate123!',
    company_name: 'Test Affiliate Company 1',
    contact_phone: '+1234567890',
    website: 'https://affiliate1.com',
    affiliate_code: 'AFFILIATE001',
    commission_rate: 0.10,
  },
  {
    email: 'testaffiliate@nexusgames.com',
    password: 'TestAffiliate123!',
    company_name: 'Test Affiliate Company',
    contact_phone: '+1234567890',
    website: 'https://testaffiliate.com',
    affiliate_code: 'TESTAFFILIATE001',
    commission_rate: 0.10,
  },
  {
    email: 'affiliate2@test.com',
    password: 'Affiliate123!',
    company_name: 'Test Affiliate Company 2',
    contact_phone: '+1234567891',
    website: 'https://affiliate2.com',
    affiliate_code: 'AFFILIATE002',
    commission_rate: 0.15,
  },
];

const dbConfig = {
  host: process.env.DB_HOST || 'nexusgames-staging-psql.postgres.database.azure.com',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'partnermatrix',
  user: process.env.DB_USER || 'pgadmin',
  password: process.env.DB_PASSWORD || 'NexusGames2024',
  ssl: { rejectUnauthorized: false },
};

async function seedAffiliates() {
  const client = new Client(dbConfig);

  try {
    console.log('🌱 Connecting to partnermatrix database...');
    console.log(`   Host: ${dbConfig.host}`);
    console.log(`   Database: ${dbConfig.database}`);
    console.log('');

    await client.connect();
    console.log('✅ Connected successfully\n');

    // Create affiliates table
    console.log('📋 Creating affiliates table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS affiliates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255),
        company_name VARCHAR(255),
        contact_phone VARCHAR(20),
        website VARCHAR(255),
        affiliate_code VARCHAR(50) UNIQUE,
        status VARCHAR(50) DEFAULT 'active',
        commission_rate DECIMAL(5, 2) DEFAULT 0.10,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX email_idx (email),
        INDEX code_idx (affiliate_code)
      );
    `);
    console.log('✅ Table ready\n');

    // Insert test affiliates
    console.log('📝 Inserting test affiliates:');
    let insertedCount = 0;

    for (const affiliate of TEST_AFFILIATES) {
      try {
        const hashedPassword = await bcrypt.hash(affiliate.password, 10);

        const result = await client.query(
          `INSERT INTO affiliates (
            email, password_hash, company_name, contact_phone,
            website, affiliate_code, status, commission_rate
          ) VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)
          ON CONFLICT (email) DO UPDATE SET
            updated_at = CURRENT_TIMESTAMP
          RETURNING email, affiliate_code`,
          [
            affiliate.email,
            hashedPassword,
            affiliate.company_name,
            affiliate.contact_phone,
            affiliate.website,
            affiliate.affiliate_code,
            affiliate.commission_rate,
          ]
        );

        console.log(`  ✅ ${affiliate.email} (${affiliate.affiliate_code})`);
        insertedCount++;
      } catch (error: any) {
        if (error.code === '23505') {
          console.log(`  ⏭️  ${affiliate.email} (already exists)`);
        } else {
          throw error;
        }
      }
    }

    console.log(`\n✓ Inserted: ${insertedCount} new affiliates\n`);

    // Verify
    console.log('🔍 Verification:');
    const verifyResult = await client.query(
      `SELECT email, company_name, affiliate_code, status, commission_rate
       FROM affiliates
       WHERE email IN ($1, $2, $3)
       ORDER BY created_at DESC`,
      [
        'affiliate1@test.com',
        'testaffiliate@nexusgames.com',
        'affiliate2@test.com',
      ]
    );

    console.table(verifyResult.rows);

    console.log('\n🎉 Seeding complete!');
    console.log(`   Total test affiliates: ${verifyResult.rows.length}`);
    console.log('\n📝 Test Credentials:');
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
