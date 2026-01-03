const { Pool } = require('pg');

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    const providerId = '225eeeaa-5cc9-4bbf-a0e9-f1456519af4f';
    const tenantId = '39ff4432-4000-4ea5-9d5e-8bc6076b40ff';
    const credentials = {
      accessKey: '0a21c5345e26839690cedeabba6d1324cb0bb03fed4b30c84e6cd19df5cc238f',
      publicKey: '4eb60a8a9cfdc5c35bccb08a6f5bd888b7cb12f72774e2e923b5dc4208a37f35'
    };

    // Check existing record
    const existingResult = await pool.query(
      'SELECT id, tenant_id, provider_id, status, credentials FROM tenant_payment_providers WHERE tenant_id = $1 AND provider_id = $2',
      [tenantId, providerId]
    );
    console.log('Existing tenant provider:', JSON.stringify(existingResult.rows, null, 2));

    if (existingResult.rows.length > 0) {
      // Update existing record
      const updateResult = await pool.query(
        "UPDATE tenant_payment_providers SET credentials = $1, status = 'ACTIVE', is_active = true, updated_at = NOW() WHERE tenant_id = $2 AND provider_id = $3 RETURNING id, tenant_id, provider_id, status",
        [JSON.stringify(credentials), tenantId, providerId]
      );
      console.log('UPDATED:', JSON.stringify(updateResult.rows, null, 2));
    } else {
      // Insert new record
      const insertResult = await pool.query(
        "INSERT INTO tenant_payment_providers (id, tenant_id, provider_id, status, is_active, credentials, created_at, updated_at) VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', true, $3, NOW(), NOW()) RETURNING id, tenant_id, provider_id, status",
        [tenantId, providerId, JSON.stringify(credentials)]
      );
      console.log('INSERTED:', JSON.stringify(insertResult.rows, null, 2));
    }

    console.log('SUCCESS: Pay2Local credentials configured for tenant goldplay (39ff4432-4000-4ea5-9d5e-8bc6076b40ff)');

  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();
