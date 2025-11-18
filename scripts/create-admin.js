/**
 * Create Admin User Script
 *
 * Usage: node scripts/create-admin.js
 *
 * Creates a test admin user in the database
 * Email: admin@nexusgames.com
 * Password: Admin@123
 */

const bcrypt = require('bcrypt');
const { Client } = require('pg');

async function createAdminUser() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    database: 'gammatrix',
    user: 'postgres',
    password: 'postgres',
  });

  try {
    await client.connect();
    console.log('✅ Connected to database');

    // Create admins table if it doesn't exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'ADMIN',
        permissions TEXT[] DEFAULT ARRAY['READ', 'WRITE', 'DELETE', 'MANAGE_USERS', 'MANAGE_GAMES', 'MANAGE_TRANSACTIONS'],
        status VARCHAR(50) DEFAULT 'ACTIVE',
        "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        "lastLoginAt" TIMESTAMP
      );
    `);
    console.log('✅ Admins table ready');

    // Hash the password
    const password = 'Admin@123';
    const hashedPassword = await bcrypt.hash(password, 10);
    console.log('✅ Password hashed');

    // Insert admin user
    const result = await client.query(`
      INSERT INTO admins (email, password, name, role, permissions, status)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (email)
      DO UPDATE SET
        password = EXCLUDED.password,
        "updatedAt" = CURRENT_TIMESTAMP
      RETURNING id, email, name, role, permissions, status, "createdAt";
    `, [
      'admin@nexusgames.com',
      hashedPassword,
      'Admin User',
      'SUPER_ADMIN',
      ['READ', 'WRITE', 'DELETE', 'MANAGE_USERS', 'MANAGE_GAMES', 'MANAGE_TRANSACTIONS', 'MANAGE_SETTINGS', 'VIEW_REPORTS'],
      'ACTIVE'
    ]);

    console.log('\n✅ Admin user created successfully!\n');
    console.log('Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Email:    admin@nexusgames.com');
    console.log('Password: Admin@123');
    console.log('Role:     SUPER_ADMIN');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log('Admin Details:');
    console.log(result.rows[0]);

  } catch (error) {
    console.error('❌ Error creating admin user:', error.message);
    throw error;
  } finally {
    await client.end();
    console.log('\n✅ Database connection closed');
  }
}

// Run the script
createAdminUser()
  .then(() => {
    console.log('\n✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error);
    process.exit(1);
  });
