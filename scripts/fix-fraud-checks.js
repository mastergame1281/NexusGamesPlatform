const { Pool } = require('pg');

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    console.log("Fixing fraud_checks table columns...");

    // Check current columns
    const result = await pool.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'fraud_checks'
    `);
    console.log("Current columns:", result.rows.map(r => r.column_name).join(", "));

    // The entity has deviceData without name: 'device_data', so TypeORM looks for deviceData
    // But migration created device_data. Let's rename it.
    try {
      await pool.query(`
        ALTER TABLE fraud_checks
        RENAME COLUMN device_data TO "deviceData"
      `);
      console.log("Renamed device_data to deviceData");
    } catch (e) {
      // Maybe column doesn't exist, add it
      await pool.query(`
        ALTER TABLE fraud_checks
        ADD COLUMN IF NOT EXISTS "deviceData" jsonb
      `);
      console.log("Added deviceData column");
    }

    console.log("SUCCESS: fraud_checks table fixed");
  } catch (error) {
    console.error("ERROR:", error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();
