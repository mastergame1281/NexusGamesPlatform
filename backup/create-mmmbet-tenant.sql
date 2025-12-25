-- Insert mmmbet tenant into whitelabelengine database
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
    'MMMBet Casino',
    'mmmbet',
    'mmmbet',
    'ACTIVE',
    'ENTERPRISE',
    'owner@mmmbet.xyz',
    'MMMBet Owner',
    'MMMBet Gaming Ltd',
    'Malta',
    'Premier online casino and sportsbook',
    '{"domain": "mmmbet.xyz", "primaryDomain": "staging.mmmbet.xyz", "affiliateDomain": "affiliate.staging.mmmbet.xyz"}'::jsonb,
    '{"maxPlayers": 100000, "maxApiCallsPerDay": 1000000, "maxStorageMB": 10000, "maxCustomDomains": 5, "maxAdminUsers": 20, "features": ["sports", "casino", "live-casino", "poker"]}'::jsonb,
    true,
    NOW()
) RETURNING id, name, slug, subdomain, status, tier, created_at;
