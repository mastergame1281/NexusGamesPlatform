const { Client } = require('pg');

const client = new Client({
  host: 'localhost',
  port: 5432,
  database: 'partner_matrix',
  user: 'postgres',
  password: 'postgres',
});

async function verify() {
  try {
    await client.connect();
    const result = await client.query(
      'SELECT id, code, contact_email, company_name, status, kyc_status, tenant_id, tier_level, type, created_at FROM affiliates WHERE contact_email = $1',
      ['e2e-test@nexusgames.xyz']
    );

    if (result.rows.length === 0) {
      console.log('Account NOT found in database!');
      process.exit(1);
    }

    console.log('✓ Account found in database:');
    console.log(JSON.stringify(result.rows[0], null, 2));
    await client.end();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

verify();
