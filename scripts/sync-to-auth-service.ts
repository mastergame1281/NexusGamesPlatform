import { Client } from 'pg';
import * as bcrypt from 'bcrypt';
import * as https from 'https';

const affiliates = [
  { email: 'affiliate1@test.com', password: 'Affiliate123!', tenantId: 'test-tenant' },
  { email: 'testaffiliate@nexusgames.com', password: 'TestAffiliate123!', tenantId: 'test-tenant' },
  { email: 'affiliate2@test.com', password: 'Affiliate123!', tenantId: 'test-tenant' },
];

const dbConfig = {
  host: 'nexusgames-staging-psql.postgres.database.azure.com',
  port: 5432,
  database: 'partnermatrix',
  user: 'pgadmin',
  password: 'NexusGames2024',
  ssl: { rejectUnauthorized: false },
};

const authServiceUrl = 'https://api.staging.nexusgames.xyz';
const internalApiKey = process.env.INTERNAL_API_KEY || 'your-internal-api-key';

function httpsPost(url: string, data: any, headers: any): Promise<any> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 443,
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      rejectUnauthorized: false, // For staging only!
    };

    const req = https.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        resolve({
          status: res.statusCode,
          data: responseData ? JSON.parse(responseData) : null,
        });
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(JSON.stringify(data));
    req.end();
  });
}

async function syncToAuthService() {
  const client = new Client(dbConfig);

  try {
    await client.connect();
    console.log('✅ Connected to partner-matrix database\n');

    // Get affiliates from database
    const existingResult = await client.query(
      `SELECT id, contact_email, company_name, code, status, tenant_id FROM affiliates
       WHERE contact_email IN ($1, $2, $3)`,
      [affiliates[0].email, affiliates[1].email, affiliates[2].email]
    );

    console.log(`Found ${existingResult.rows.length} affiliates in database:\n`);

    if (existingResult.rows.length === 0) {
      console.log('❌ No affiliates found. Run seed script first.\n');
      process.exit(1);
    }

    console.table(existingResult.rows);

    // Sync each to auth-service
    console.log('\n🔄 Syncing affiliates to auth-service...\n');

    for (const affiliate of existingResult.rows) {
      const affiliateEmail = affiliate.contact_email;
      const testData = affiliates.find(a => a.email === affiliateEmail);

      if (!testData) {
        console.log(`⚠️  ${affiliateEmail} - No test data configured`);
        continue;
      }

      const passwordHash = await bcrypt.hash(testData.password, 12);

      try {
        console.log(`📝 Syncing: ${affiliateEmail}`);

        const syncPayload = {
          id: affiliate.id,
          email: affiliateEmail.toLowerCase(),
          username: affiliateEmail.toLowerCase(),
          passwordHash: passwordHash,
          type: 'affiliate',
          status: 'active',
          tenantId: testData.tenantId,
          metadata: {
            affiliateCode: affiliate.code,
            companyName: affiliate.company_name,
            syncedAt: new Date().toISOString(),
          },
        };

        const response = await httpsPost(
          `${authServiceUrl}/api/v1/internal/users/sync`,
          syncPayload,
          {
            'X-Internal-Api-Key': internalApiKey,
            'Content-Type': 'application/json',
          }
        );

        if (response.status === 200 || response.status === 201) {
          console.log(`  ✅ Synced successfully\n`);
        } else {
          console.log(`  ⚠️  Status ${response.status}`);
          if (response.data?.message) {
            console.log(`     Message: ${response.data.message}\n`);
          } else {
            console.log(`     Response: ${JSON.stringify(response.data)}\n`);
          }
        }
      } catch (error: any) {
        console.log(`  ❌ Error: ${error.message}\n`);
      }
    }

    console.log('\n✅ Sync complete!');
    console.log('\n🧪 Test login with:');
    console.log(`curl -X POST ${authServiceUrl}/api/partner/auth/login \\`);
    console.log(`  -H "X-Tenant-ID: test-tenant" \\`);
    console.log(`  -H "Content-Type: application/json" \\`);
    console.log(`  -d '{"email": "affiliate1@test.com", "password": "Affiliate123!"}'`);

  } catch (error) {
    console.error('❌ Fatal Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

syncToAuthService();
