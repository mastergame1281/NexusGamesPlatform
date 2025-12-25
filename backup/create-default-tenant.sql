-- Insert default tenant (required for super admin and system operations)
INSERT INTO tenants (
    name,
    slug,
    subdomain,
    status,
    tier,
    owner_email,
    owner_name,
    company_name,
    country,
    description,
    metadata,
    resource_limits,
    is_active,
    activated_at
) VALUES (
    'NexusGames Platform',
    'default',
    'platform',
    'ACTIVE',
    'ENTERPRISE',
    'superadmin@nexusgames.com',
    'Super Administrator',
    'NexusGames Ltd',
    'Global',
    'Default platform tenant for system administration',
    '{"domain": "nexusgames.xyz", "primaryDomain": "platform.nexusgames.xyz", "type": "system"}'::jsonb,
    '{"maxPlayers": 999999999, "maxApiCallsPerDay": 999999999, "maxStorageMB": 999999999, "maxCustomDomains": 999, "maxAdminUsers": 999, "features": ["*"]}'::jsonb,
    true,
    NOW()
) RETURNING id, name, slug, subdomain, status, tier, created_at;
