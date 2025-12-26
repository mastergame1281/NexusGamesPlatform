import { Client } from 'pg';

const dbConfig = {
  host: 'nexusgames-staging-psql.postgres.database.azure.com',
  port: 5432,
  database: 'partnermatrix',
  user: 'pgadmin',
  password: 'NexusGames2024',
  ssl: { rejectUnauthorized: false },
};

async function checkSchema() {
  const client = new Client(dbConfig);
  try {
    await client.connect();
    console.log('Checking table schema...\n');

    const result = await client.query(`
      SELECT 
        column_name,
        data_type,
        is_nullable
      FROM 
        information_schema.columns
      WHERE 
        table_name = 'affiliates'
      ORDER BY 
        ordinal_position;
    `);

    console.log('Affiliates table columns:');
    console.table(result.rows);

    if (result.rows.length === 0) {
      console.log('\n❌ Table "affiliates" does not exist');
    }
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await client.end();
  }
}

checkSchema();
