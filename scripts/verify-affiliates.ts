import { Client } from 'pg';

const dbConfig = {
  host: 'nexusgames-staging-psql.postgres.database.azure.com',
  port: 5432,
  database: 'partnermatrix',
  user: 'pgadmin',
  password: 'NexusGames2024',
  ssl: { rejectUnauthorized: false },
};

async function verify() {
  const client = new Client(dbConfig);

  try {
    console.log('🔗 Connecting to database...\n');
    await client.connect();
    console.log('✅ Connected\n');

    const result = await client.query(
      `SELECT id, contact_email, company_name, code, status, tenant_id
       FROM affiliates
       WHERE contact_email IN ('affiliate1@test.com', 'testaffiliate@nexusgames.com', 'affiliate2@test.com')`
    );

    if (result.rows.length === 0) {
      console.log('❌ No test affiliates found in database');
      console.log('\nYou need to run the seed script first:');
      console.log('npx ts-node scripts/seed-affiliates-final.ts\n');
      process.exit(1);
    }

    console.log(`✅ Found ${result.rows.length} test affiliates:\n`);
    console.table(result.rows);

    console.log('\n✅ Affiliates exist in partner-matrix database');
    console.log('\n⚠️  However, they also need to be synced to auth-service');
    console.log('   Run: npx ts-node check-and-sync-affiliates.ts\n');

  } catch (error: any) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

verify();
