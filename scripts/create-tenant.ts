import * as https from 'https';
import * as readline from 'readline';

// ============================================================================
// CONFIGURATION
// ============================================================================

const API_BASE_URL = 'https://api.staging.nexusgames.xyz';

// Default admin credentials (change in production)
const DEFAULT_ADMIN_EMAIL = 'superadmin@nexusgames.com';
const DEFAULT_ADMIN_PASSWORD = 'SuperAdmin123!';

// ============================================================================
// HTTP UTILITIES
// ============================================================================

interface HttpResponse {
  status: number;
  data: any;
}

function httpRequest(
  method: string,
  url: string,
  data?: any,
  headers?: Record<string, string>
): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 443,
      path: urlObj.pathname + urlObj.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      rejectUnauthorized: false,
    };

    const req = https.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => (responseData += chunk));
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode || 0,
            data: responseData ? JSON.parse(responseData) : null,
          });
        } catch {
          resolve({ status: res.statusCode || 0, data: responseData });
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

// ============================================================================
// TENANT CONFIGURATION INTERFACE
// ============================================================================

interface TenantConfig {
  // Basic Info
  name: string;
  slug: string;
  ownerEmail: string;
  ownerName: string;
  ownerPhone?: string;
  companyName?: string;
  country?: string;
  tier: 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';

  // Domains
  playerDomain: string;
  affiliateDomain: string;
  adminDomain: string;

  // Optional
  description?: string;
}

// ============================================================================
// PREDEFINED TENANT CONFIGURATIONS
// ============================================================================

const TENANT_CONFIGS: Record<string, TenantConfig> = {
  goldplay: {
    name: 'GoldPlay',
    slug: 'goldplay',
    ownerEmail: 'admin@goldplay.net',
    ownerName: 'GoldPlay Admin',
    companyName: 'GoldPlay Gaming Ltd',
    country: 'MT',
    tier: 'PROFESSIONAL',
    playerDomain: 'goldplay.net',
    affiliateDomain: 'affiliate.goldplay.net',
    adminDomain: 'goldplay.backoffice.nexusgames.xyz',
    description: 'GoldPlay Gaming Platform',
  },
  jb007: {
    name: 'JB007',
    slug: 'jb007',
    ownerEmail: 'admin@jb007.live',
    ownerName: 'JB007 Admin',
    companyName: 'JB007 Gaming',
    country: 'BD',
    tier: 'PROFESSIONAL',
    playerDomain: 'jb007.live',
    affiliateDomain: 'affiliate.jb007.live',
    adminDomain: 'jb007.backoffice.nexusgames.xyz',
    description: 'JB007 Gaming Platform',
  },
};

// ============================================================================
// INTERACTIVE INPUT
// ============================================================================

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string, defaultValue?: string): Promise<string> {
  const suffix = defaultValue ? ` [${defaultValue}]` : '';
  return new Promise((resolve) => {
    rl.question(`${question}${suffix}: `, (answer) => {
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

async function promptTenantConfig(): Promise<TenantConfig> {
  console.log('\n' + '═'.repeat(70));
  console.log('TENANT CONFIGURATION');
  console.log('═'.repeat(70) + '\n');

  const name = await prompt('Tenant Name (e.g., GoldPlay)');
  const slug = await prompt('Slug (lowercase, hyphens only)', name.toLowerCase().replace(/\s+/g, '-'));
  const ownerEmail = await prompt('Owner Email');
  const ownerName = await prompt('Owner Name');
  const companyName = await prompt('Company Name (optional)');
  const country = await prompt('Country Code (e.g., MT, US)', 'MT');
  const tier = await prompt('Tier (FREE/STARTER/PROFESSIONAL/ENTERPRISE)', 'PROFESSIONAL') as TenantConfig['tier'];

  console.log('\n' + '─'.repeat(70));
  console.log('DOMAIN CONFIGURATION');
  console.log('─'.repeat(70) + '\n');

  const playerDomain = await prompt('Player Portal Domain (e.g., goldplay.net)');
  const affiliateDomain = await prompt('Affiliate Portal Domain', `affiliate.${playerDomain}`);
  const adminDomain = await prompt('Admin Portal Domain', `${slug}.backoffice.nexusgames.xyz`);

  return {
    name,
    slug,
    ownerEmail,
    ownerName,
    companyName: companyName || undefined,
    country,
    tier,
    playerDomain,
    affiliateDomain,
    adminDomain,
  };
}

// ============================================================================
// TENANT CREATION
// ============================================================================

class TenantCreator {
  private token: string = '';

  async authenticate(email: string, password: string): Promise<boolean> {
    console.log('\n⏳ Authenticating...');

    const response = await httpRequest('POST', `${API_BASE_URL}/auth/login`, {
      email,
      password,
    });

    if (response.status === 200 || response.status === 201) {
      this.token = response.data?.accessToken || response.data?.access_token;
      if (this.token) {
        console.log('✅ Authentication successful');
        return true;
      }
    }

    console.log(`❌ Authentication failed: ${response.data?.message || 'Unknown error'}`);
    return false;
  }

  async createTenant(config: TenantConfig): Promise<string | null> {
    console.log(`\n⏳ Creating tenant "${config.name}"...`);

    const response = await httpRequest(
      'POST',
      `${API_BASE_URL}/whitelabel/api/v1/tenants`,
      {
        name: config.name,
        slug: config.slug,
        subdomain: config.slug,
        ownerEmail: config.ownerEmail,
        ownerName: config.ownerName,
        ownerPhone: config.ownerPhone,
        companyName: config.companyName,
        country: config.country,
        tier: config.tier,
        description: config.description,
      },
      { Authorization: `Bearer ${this.token}` }
    );

    if (response.status === 201 || response.status === 200) {
      const tenantId = response.data?.id || response.data?.data?.id;
      console.log(`✅ Tenant created: ${tenantId}`);
      return tenantId;
    }

    console.log(`❌ Failed to create tenant: ${JSON.stringify(response.data)}`);
    return null;
  }

  async addDomain(
    tenantId: string,
    domain: string,
    portalType: 'PLAYER' | 'AFFILIATE' | 'ADMIN'
  ): Promise<boolean> {
    console.log(`   ⏳ Adding ${portalType} domain: ${domain}`);

    const response = await httpRequest(
      'POST',
      `${API_BASE_URL}/whitelabel/api/v1/tenants/${tenantId}/domains`,
      {
        domain,
        isPrimary: true,
        portalType,
      },
      { Authorization: `Bearer ${this.token}` }
    );

    if (response.status === 201 || response.status === 200) {
      console.log(`   ✅ ${portalType} domain added`);
      return true;
    }

    console.log(`   ❌ Failed: ${response.data?.message || JSON.stringify(response.data)}`);
    return false;
  }

  async triggerProvisioning(tenantId: string): Promise<boolean> {
    console.log('\n⏳ Triggering provisioning...');

    const response = await httpRequest(
      'POST',
      `${API_BASE_URL}/whitelabel/api/v1/admin/tenants/${tenantId}/provision`,
      {},
      { Authorization: `Bearer ${this.token}` }
    );

    if (response.status === 200 || response.status === 201) {
      console.log('✅ Provisioning started');
      return true;
    }

    console.log(`⚠️  Provisioning trigger returned: ${response.status} - ${JSON.stringify(response.data)}`);
    return false;
  }

  async activateTenant(tenantId: string): Promise<boolean> {
    console.log('\n⏳ Activating tenant...');

    const response = await httpRequest(
      'POST',
      `${API_BASE_URL}/whitelabel/api/v1/tenants/${tenantId}/activate`,
      {},
      { Authorization: `Bearer ${this.token}` }
    );

    if (response.status === 200 || response.status === 201) {
      console.log('✅ Tenant activated');
      return true;
    }

    console.log(`⚠️  Activation returned: ${response.status}`);
    return false;
  }

  async getTenant(tenantId: string): Promise<any> {
    const response = await httpRequest(
      'GET',
      `${API_BASE_URL}/whitelabel/api/v1/tenants/${tenantId}`,
      undefined,
      { Authorization: `Bearer ${this.token}` }
    );
    return response.data;
  }
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
  console.log('\n' + '═'.repeat(70));
  console.log('  NEXUSGAMES TENANT CREATION TOOL');
  console.log('═'.repeat(70));

  const args = process.argv.slice(2);
  let config: TenantConfig;

  // Check for predefined tenant
  if (args[0] && TENANT_CONFIGS[args[0]]) {
    console.log(`\n📋 Using predefined config: ${args[0]}`);
    config = TENANT_CONFIGS[args[0]];
  } else if (args[0] === '--interactive' || args.length === 0) {
    config = await promptTenantConfig();
  } else {
    console.log('\nUsage:');
    console.log('  npx ts-node create-tenant.ts                  # Interactive mode');
    console.log('  npx ts-node create-tenant.ts goldplay         # Use predefined config');
    console.log('  npx ts-node create-tenant.ts --interactive    # Interactive mode');
    console.log('\nPredefined tenants:', Object.keys(TENANT_CONFIGS).join(', '));
    rl.close();
    return;
  }

  // Display configuration
  console.log('\n' + '─'.repeat(70));
  console.log('CONFIGURATION SUMMARY');
  console.log('─'.repeat(70));
  console.log(`  Name:             ${config.name}`);
  console.log(`  Slug:             ${config.slug}`);
  console.log(`  Owner:            ${config.ownerName} <${config.ownerEmail}>`);
  console.log(`  Company:          ${config.companyName || 'N/A'}`);
  console.log(`  Tier:             ${config.tier}`);
  console.log(`  Player Portal:    ${config.playerDomain}`);
  console.log(`  Affiliate Portal: ${config.affiliateDomain}`);
  console.log(`  Admin Portal:     ${config.adminDomain}`);
  console.log('─'.repeat(70));

  const confirm = await prompt('\nProceed with tenant creation? (yes/no)', 'yes');
  if (confirm.toLowerCase() !== 'yes' && confirm.toLowerCase() !== 'y') {
    console.log('\n❌ Cancelled');
    rl.close();
    return;
  }

  // Get admin credentials
  const adminEmail = await prompt('\nAdmin email', DEFAULT_ADMIN_EMAIL);
  const adminPassword = await prompt('Admin password', DEFAULT_ADMIN_PASSWORD);

  const creator = new TenantCreator();

  // Authenticate
  if (!(await creator.authenticate(adminEmail, adminPassword))) {
    rl.close();
    return;
  }

  // Create tenant
  const tenantId = await creator.createTenant(config);
  if (!tenantId) {
    rl.close();
    return;
  }

  // Add domains
  console.log('\n⏳ Configuring domains...');
  await creator.addDomain(tenantId, config.playerDomain, 'PLAYER');
  await creator.addDomain(tenantId, config.affiliateDomain, 'AFFILIATE');
  await creator.addDomain(tenantId, config.adminDomain, 'ADMIN');

  // Trigger provisioning
  await creator.triggerProvisioning(tenantId);

  // Activate tenant
  await creator.activateTenant(tenantId);

  // Get final tenant info
  const tenant = await creator.getTenant(tenantId);

  // Print summary
  console.log('\n' + '═'.repeat(70));
  console.log('  TENANT CREATED SUCCESSFULLY!');
  console.log('═'.repeat(70));
  console.log(`
  Tenant ID:        ${tenantId}
  Name:             ${config.name}
  Slug:             ${config.slug}
  Status:           ${tenant?.status || 'PENDING'}

  PORTALS:
  ────────────────────────────────────────────────────────────────────
  Player Portal:    https://${config.playerDomain}
  Affiliate Portal: https://${config.affiliateDomain}
  Admin Portal:     https://${config.adminDomain}

  NEXT STEPS:
  ────────────────────────────────────────────────────────────────────
  1. Configure DNS records for custom domains
  2. Wait for SSL certificate provisioning
  3. Configure payment gateways via API or admin portal
  4. Set up game providers
  5. Configure bonus templates
  6. Create tenant admin user

  DNS RECORDS REQUIRED:
  ────────────────────────────────────────────────────────────────────
  ${config.playerDomain}              CNAME  → nexusgames.xyz
  ${config.affiliateDomain}   CNAME  → nexusgames.xyz
  ${config.adminDomain} (already on nexusgames.xyz subdomain)
`);
  console.log('═'.repeat(70));

  rl.close();
}

// Error handling
main().catch((error) => {
  console.error('❌ Error:', error.message);
  rl.close();
  process.exit(1);
});
