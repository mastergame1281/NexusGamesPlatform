const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');

async function generateSuperAdminSQL() {
  const email = 'superadmin@nexusgames.com';
  const password = '1234567';
  const tenantId = 'default';

  // Hash password with bcrypt (salt rounds: 10)
  const passwordHash = await bcrypt.hash(password, 10);
  const userId = uuidv4();

  const sql = `
-- Create superadmin user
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
  "failedLoginAttempts",
  "createdAt",
  "updatedAt"
) VALUES (
  '${userId}',
  '${email}',
  'superadmin',
  '${passwordHash}',
  'admin',
  'active',
  '${tenantId}',
  '["super_admin", "admin", "tenant_admin"]'::jsonb,
  '["*:*"]'::text[],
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
  "updatedAt" = NOW();

SELECT id, email, username, type, roles, "tenantId", status
FROM users
WHERE email = '${email}' AND "tenantId" = '${tenantId}';
`;

  console.log('=== SQL to create/update superadmin user ===');
  console.log(sql);
  console.log('\n=== User Details ===');
  console.log(`Email: ${email}`);
  console.log(`Password: ${password}`);
  console.log(`Tenant: ${tenantId}`);
  console.log(`User ID: ${userId}`);
  console.log(`Password Hash: ${passwordHash}`);
}

generateSuperAdminSQL().catch(console.error);
