const { Client } = require('pg');

async function createSuperAdmin() {
  const client = new Client({
    host: process.env.DB_HOST || 'nexusgames-staging-psql.postgres.database.azure.com',
    port: 5432,
    database: process.env.DB_NAME || 'authservice',
    user: process.env.DB_USERNAME || 'pgadmin',
    password: process.env.DB_PASSWORD || 'NexusGames2024',
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to database');

    const passwordHash = '$2b$10$asH1JFDKeAV.qm6JAjGAVun6vf2o/KDNptNZIkA9FpMs9VlACxhKa';

    const result = await client.query(`
      INSERT INTO users (
        id,
        email,
        username,
        "passwordHash",
        type,
        status,
        "tenantId",
        roles,
        permissions,
        metadata,
        "emailVerified",
        "mfaEnabled",
        failed_login_attempts,
        "createdAt",
        "updatedAt"
      ) VALUES (
        gen_random_uuid(),
        'superadmin@nexusgames.com',
        'superadmin',
        $1,
        'admin',
        'active',
        'default',
        '["super_admin", "admin", "tenant_admin"]'::jsonb,
        ARRAY['*:*'],
        '{"createdBy": "system", "adminRole": "SUPER_ADMIN"}'::jsonb,
        true,
        false,
        0,
        NOW(),
        NOW()
      )
      ON CONFLICT (email, "tenantId") DO UPDATE SET
        "passwordHash" = EXCLUDED."passwordHash",
        roles = EXCLUDED.roles,
        status = 'active',
        "updatedAt" = NOW()
      RETURNING id, email, username, type, roles, "tenantId", status
    `, [passwordHash]);

    console.log('\n✅ Superadmin user created/updated successfully!');
    console.log('\n=== User Details ===');
    console.log(result.rows[0]);
    console.log('\n=== Login Credentials ===');
    console.log('Email: superadmin@nexusgames.com');
    console.log('Password: 1234567');
    console.log('Tenant: default');

  } catch (err) {
    console.error('❌ Error:', err.message);
    throw err;
  } finally {
    await client.end();
  }
}

createSuperAdmin().catch(err => {
  console.error(err);
  process.exit(1);
});
