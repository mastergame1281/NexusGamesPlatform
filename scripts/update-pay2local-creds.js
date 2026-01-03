const { Pool } = require('pg');

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    // Check pay2local provider
    const providerResult = await pool.query(
      "SELECT id, code, name FROM payment_providers WHERE code = $1",
      ['pay2local']
    );
    console.log('Payment Provider:', JSON.stringify(providerResult.rows, null, 2));

    if (providerResult.rows.length === 0) {
      console.log('ERROR: pay2local provider not found');
      process.exit(1);
    }

    const providerId = providerResult.rows[0].id;
    const tenantId = '39ff4432-4000-4ea5-9d5e-8bc6076b40ff';
    const credentials = {
      accessKey: '0a21c5345e26839690cedeabba6d1324cb0bb03fed4b30c84e6cd19df5cc238f',
      publicKey: '4eb60a8a9cfdc5c35bccb08a6f5bd888b7cb12f72774e2e923b5dc4208a37f35'
    };

    // Check existing tenant_payment_providers for this tenant and provider
    const existingResult = await pool.query(
      `SELECT id, "tenantId", "providerId", status, credentials
       FROM tenant_payment_providers
       WHERE "tenantId" = $1 AND "providerId" = $2`,
      [tenantId, providerId]
    );
    console.log('Existing tenant provider:', JSON.stringify(existingResult.rows, null, 2));

    if (existingResult.rows.length > 0) {
      // Update existing record
      const updateResult = await pool.query(
        `UPDATE tenant_payment_providers
         SET credentials = $1, status = 'ACTIVE', "updatedAt" = NOW()
         WHERE "tenantId" = $2 AND "providerId" = $3
         RETURNING id, "tenantId", "providerId", status`,
        [JSON.stringify(credentials), tenantId, providerId]
      );
      console.log('UPDATED:', JSON.stringify(updateResult.rows, null, 2));
    } else {
      // Insert new record
      const insertResult = await pool.query(
        `INSERT INTO tenant_payment_providers
         ("tenantId", "providerId", status, credentials, "createdAt", "updatedAt")
         VALUES ($1, $2, 'ACTIVE', $3, NOW(), NOW())
         RETURNING id, "tenantId", "providerId", status`,
        [tenantId, providerId, JSON.stringify(credentials)]
      );
      console.log('INSERTED:', JSON.stringify(insertResult.rows, null, 2));
    }

    console.log('SUCCESS: Pay2Local credentials configured for tenant goldplay');

  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();
