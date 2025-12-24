-- Add domain entries for mmmbet tenant

-- First, get and display the tenant ID
SELECT 'Tenant ID for mmmbet:' as info, id FROM tenants WHERE slug = 'mmmbet';

-- Insert staging.mmmbet.xyz domain (player portal)
INSERT INTO tenant_domains (
    tenant_id,
    domain,
    is_primary,
    is_subdomain,
    status,
    ssl_status,
    dns_verified,
    dns_records,
    created_at,
    updated_at
)
SELECT
    id,
    'staging.mmmbet.xyz',
    true,
    true,
    'ACTIVE',
    'NONE',
    false,
    '[{"type":"CNAME","name":"staging.mmmbet.xyz","value":"nexusgames.com","verified":false}]'::jsonb,
    NOW(),
    NOW()
FROM tenants WHERE slug = 'mmmbet'
ON CONFLICT (domain) DO NOTHING;

-- Insert affiliate.staging.mmmbet.xyz domain (affiliate portal)
INSERT INTO tenant_domains (
    tenant_id,
    domain,
    is_primary,
    is_subdomain,
    status,
    ssl_status,
    dns_verified,
    dns_records,
    created_at,
    updated_at
)
SELECT
    id,
    'affiliate.staging.mmmbet.xyz',
    false,
    true,
    'ACTIVE',
    'NONE',
    false,
    '[{"type":"CNAME","name":"affiliate.staging.mmmbet.xyz","value":"nexusgames.com","verified":false}]'::jsonb,
    NOW(),
    NOW()
FROM tenants WHERE slug = 'mmmbet'
ON CONFLICT (domain) DO NOTHING;

-- Verify the domains were added
SELECT
    'Domains added for mmmbet:' as info,
    td.domain,
    td.is_primary,
    td.status,
    t.name as tenant_name
FROM tenant_domains td
JOIN tenants t ON td.tenant_id = t.id
WHERE t.slug = 'mmmbet'
ORDER BY td.is_primary DESC;
