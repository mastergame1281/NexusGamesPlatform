const { Pool } = require('pg');
async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const result = await pool.query(
    "SELECT id, tenant_id, provider_id, status, is_active, credentials FROM tenant_payment_providers WHERE tenant_id = $1",
    ["39ff4432-4000-4ea5-9d5e-8bc6076b40ff"]
  );
  console.log("GoldPlay tenant providers:", JSON.stringify(result.rows, null, 2));
  await pool.end();
}
run();
