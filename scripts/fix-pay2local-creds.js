const { Pool } = require('pg');

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    // Update GoldPlay tenant credentials with missing fields
    const result = await pool.query(`
      UPDATE tenant_payment_providers
      SET credentials = credentials || '{"baseUrl": "https://checkout.pay2local.com", "redirectUrl": "https://goldplay.nexusgames.xyz/payment/callback"}'::jsonb
      WHERE tenant_id = '39ff4432-4000-4ea5-9d5e-8bc6076b40ff'
        AND provider_id = '225eeeaa-5cc9-4bbf-a0e9-f1456519af4f'
      RETURNING id, credentials
    `);

    console.log('Updated:', JSON.stringify(result.rows[0], null, 2));
  } catch (error) {
    console.error('ERROR:', error.message);
  } finally {
    await pool.end();
  }
}

run();
