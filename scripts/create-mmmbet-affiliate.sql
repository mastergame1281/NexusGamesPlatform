-- Create affiliate user account for mmmbet tenant
-- File: scripts/create-mmmbet-affiliate.sql

-- Insert User record (auth-service)
INSERT INTO "User" (id, email, "passwordHash", "createdAt")
VALUES (
  gen_random_uuid(),
  'affiliate@mmmbet.xyz',
  -- Use bcrypt hash for password 'affiliate123' (generate using backend)
  '$2b$10$r9h5cIPz0gi.URNNX3kh2OPST9/PgBjqV8gKK1iq7j7y4X9dKR2Rm',
  NOW()
)
ON CONFLICT DO NOTHING;

-- Insert Affiliate record (partner-matrix)
-- Note: Adjust tenant_id if different from 'mmmbet'
INSERT INTO "Affiliate" (
  id,
  "tenantId",
  email,
  "firstName",
  "lastName",
  "companyName",
  code,
  status,
  "createdAt",
  "updatedAt"
)
VALUES (
  gen_random_uuid(),
  'mmmbet',
  'affiliate@mmmbet.xyz',
  'MMM',
  'Bet Affiliate',
  'MMM Bet Affiliate Program',
  'AFFILIATE_MMMBET',
  'ACTIVE',
  NOW(),
  NOW()
)
ON CONFLICT (tenant_id, code) DO NOTHING;

-- Set up default commission plan for the affiliate
-- (Assuming commission_plan exists in schema)
-- You may need to adjust this based on your actual schema

-- Verify the affiliate was created
SELECT
  id,
  email,
  code,
  status,
  "tenantId"
FROM "Affiliate"
WHERE email = 'affiliate@mmmbet.xyz'
  AND "tenantId" = 'mmmbet';
