# Manual Seed Instructions for Staging

Due to Windows/PowerShell/kubectl escaping complexity, here are **manual step-by-step instructions** that will work reliably.

## Prerequisites

- kubectl configured for `nexusgames-staging-aks`
- Access to `applications` namespace
- PowerShell terminal

## Step-by-Step Manual Seeding

### Step 1: Get Database Password

```powershell
$dbPass = kubectl get secret nexusgames-db-credentials -n applications -o jsonpath='{.data.password}' | ForEach-Object { [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($_)) }

Write-Host "Password retrieved: $($dbPass.Substring(0,3))***"
```

### Step 2: Create and Enter Pod

```powershell
kubectl run seed-manual --image=node:20-alpine -n applications --restart=Never `
    --env="DB_HOST=nexusgames-staging-psql.postgres.database.azure.com" `
    --env="DB_USER=pgadmin" `
    --env="DB_PASSWORD=$dbPass" `
    -- sleep 3600

# Wait for pod to be ready
kubectl wait --for=condition=Ready pod/seed-manual -n applications --timeout=60s

# Verify pod is running
kubectl get pod seed-manual -n applications
```

### Step 3: Install Dependencies in Pod

```powershell
kubectl exec -it seed-manual -n applications -- sh
```

Once inside the pod shell:

```sh
npm install pg bcrypt
```

### Step 4: Create Seed Script Inside Pod

Still in the pod shell, create the seed script:

```sh
cat > /tmp/seed.js << 'EOF'
const { Client } = require('pg');
const bcrypt = require('bcrypt');

const TENANTS = [
  { slug: 'casino-royale-test', name: 'Casino Royale Test', subdomain: 'casino-royale-test', status: 'active', tier: 'premium', owner_email: 'admin@casino-royale-test.com', owner_name: 'Casino Royale Admin' },
  { slug: 'lucky-bet-test', name: 'Lucky Bet Test', subdomain: 'lucky-bet-test', status: 'active', tier: 'standard', owner_email: 'admin@lucky-bet-test.com', owner_name: 'Lucky Bet Admin' },
  { slug: 'mega-spin-test', name: 'Mega Spin Test', subdomain: 'mega-spin-test', status: 'active', tier: 'enterprise', owner_email: 'admin@mega-spin-test.com', owner_name: 'Mega Spin Admin' }
];

async function main() {
  console.log('Multi-Tenant Seeder for Staging');
  console.log('================================\n');

  const wl = new Client({
    host: process.env.DB_HOST,
    port: 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'whitelabelengine',
    ssl: { rejectUnauthorized: false }
  });

  const gm = new Client({
    host: process.env.DB_HOST,
    port: 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'gammatrix',
    ssl: { rejectUnauthorized: false }
  });

  await wl.connect();
  await gm.connect();
  console.log('[OK] Connected\n');

  // Seed tenants
  console.log('Seeding tenants...');
  for (const t of TENANTS) {
    const exists = await wl.query('SELECT id FROM tenants WHERE slug = $1', [t.slug]);
    if (exists.rows.length > 0) {
      console.log('  [SKIP]', t.name);
      continue;
    }
    await wl.query(
      'INSERT INTO tenants (name, slug, subdomain, status, tier, owner_email, owner_name, is_active, created_at, updated_at) VALUES ($1, $2, $3, $4::tenant_status, $5::tenant_tier, $6, $7, true, NOW(), NOW())',
      [t.name, t.slug, t.subdomain, t.status, t.tier, t.owner_email, t.owner_name]
    );
    console.log('  [OK]', t.name);
  }

  // Seed players and wallets
  const pw = await bcrypt.hash('Test1234!', 10);
  for (const t of TENANTS) {
    console.log('\nSeeding', t.name, '...');

    // Create 50 players
    let created = 0;
    for (let i = 1; i <= 50; i++) {
      const email = `player${i}@${t.slug}.com`;
      const exists = await gm.query('SELECT id FROM players WHERE email = $1', [email]);
      if (exists.rows.length > 0) continue;

      await gm.query(
        'INSERT INTO players (tenant_id, email, username, password, first_name, last_name, status, currency, email_verified, phone_verified, kyc_verified) VALUES ($1, $2, $3, $4, $5, $6, $7::player_status, $8, true, false, false)',
        [t.slug, email, `player${i}_${t.slug}`, pw, `Player${i}`, 'Test', 'active', 'USD']
      );
      created++;
    }
    console.log('  [OK] Created', created, 'players');

    // Create wallets
    const players = await gm.query('SELECT id FROM players WHERE tenant_id = $1', [t.slug]);
    let wallets = 0;
    for (const p of players.rows) {
      const exists = await gm.query('SELECT id FROM wallets WHERE player_id = $1', [p.id]);
      if (exists.rows.length > 0) continue;

      await gm.query(
        'INSERT INTO wallets (player_id, currency, balance, available_balance, bonus_balance) VALUES ($1, $2, $3, $4, $5)',
        [p.id, 'USD', 1000.00, 1000.00, 0.00]
      );
      wallets++;
    }
    console.log('  [OK] Created', wallets, 'wallets');
  }

  console.log('\n[SUCCESS] Complete!');
  console.log('\nTest credentials:');
  console.log('  player1@casino-royale-test.com / Test1234!');
  console.log('  player1@lucky-bet-test.com / Test1234!');
  console.log('  player1@mega-spin-test.com / Test1234!');

  await wl.end();
  await gm.end();
}

main().catch(e => { console.error(e); process.exit(1); });
EOF
```

### Step 5: Run the Seed

Still in the pod shell:

```sh
node /tmp/seed.js
```

You should see output like:

```
Multi-Tenant Seeder for Staging
================================

[OK] Connected

Seeding tenants...
  [OK] Casino Royale Test
  [OK] Lucky Bet Test
  [OK] Mega Spin Test

Seeding Casino Royale Test ...
  [OK] Created 50 players
  [OK] Created 50 wallets

Seeding Lucky Bet Test ...
  [OK] Created 50 players
  [OK] Created 50 wallets

Seeding Mega Spin Test ...
  [OK] Created 50 players
  [OK] Created 50 wallets

[SUCCESS] Complete!

Test credentials:
  player1@casino-royale-test.com / Test1234!
  player1@lucky-bet-test.com / Test1234!
  player1@mega-spin-test.com / Test1234!
```

### Step 6: Exit Pod and Verify

Exit the pod shell:

```sh
exit
```

Back in PowerShell, verify the data:

```powershell
# Check tenants
kubectl run verify-tenants --rm -i --restart=Never --image=postgres:15 -n applications -- `
    psql "postgresql://pgadmin:$dbPass@nexusgames-staging-psql.postgres.database.azure.com:5432/whitelabelengine?sslmode=require" `
    -c "SELECT slug, name FROM tenants WHERE slug LIKE '%-test';"

# Check players
kubectl run verify-players --rm -i --restart=Never --image=postgres:15 -n applications -- `
    psql "postgresql://pgadmin:$dbPass@nexusgames-staging-psql.postgres.database.azure.com:5432/gammatrix?sslmode=require" `
    -c "SELECT tenant_id, COUNT(*) FROM players WHERE tenant_id LIKE '%-test' GROUP BY tenant_id;"

# Check wallets
kubectl run verify-wallets --rm -i --restart=Never --image=postgres:15 -n applications -- `
    psql "postgresql://pgadmin:$dbPass@nexusgames-staging-psql.postgres.database.azure.com:5432/gammatrix?sslmode=require" `
    -c "SELECT COUNT(*), SUM(balance) FROM wallets WHERE player_id IN (SELECT id FROM players WHERE tenant_id LIKE '%-test');"
```

Expected results:
- **3 tenants** (casino-royale-test, lucky-bet-test, mega-spin-test)
- **50 players per tenant** (150 total)
- **150 wallets** with total balance 150,000.00

### Step 7: Cleanup Pod

```powershell
kubectl delete pod seed-manual -n applications
```

## What Was Created

| Item | Count | Details |
|------|-------|---------|
| Tenants | 3 | casino-royale-test, lucky-bet-test, mega-spin-test |
| Players | 150 | 50 per tenant |
| Wallets | 150 | 1000 USD each |
| Total Balance | 150,000 USD | Available for testing |

## Test Accounts

All players have password: `Test1234!`

**Casino Royale Test:**
- player1@casino-royale-test.com
- player2@casino-royale-test.com
- ... (up to player50)

**Lucky Bet Test:**
- player1@lucky-bet-test.com
- player2@lucky-bet-test.com
- ... (up to player50)

**Mega Spin Test:**
- player1@mega-spin-test.com
- player2@mega-spin-test.com
- ... (up to player50)

## Running Integration Tests

After seeding, you can run integration tests:

```powershell
# Quick validation
.\scripts\test-staging-simple.ps1

# Full suite (requires test updates for -test tenant codes)
# Update test assertions to use casino-royale-test instead of casino-royale
```

## Troubleshooting

**Pod fails to connect to database:**
- Ensure pod is running **inside AKS** (staging DB blocks external connections)
- Check database password is correct

**"Relation does not exist" errors:**
- Verify you're connected to the correct database (whitelabelengine for tenants, gammatrix for players)

**Tenant already exists:**
- The script skips existing data - this is normal and safe

**Want to start fresh:**
```sh
# WARNING: Deletes all test data
kubectl run cleanup --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "postgresql://pgadmin:PASSWORD@nexusgames-staging-psql.postgres.database.azure.com:5432/gammatrix?sslmode=require" \
  -c "DELETE FROM wallets WHERE player_id IN (SELECT id FROM players WHERE tenant_id LIKE '%-test');"

kubectl run cleanup2 --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "postgresql://pgadmin:PASSWORD@nexusgames-staging-psql.postgres.database.azure.com:5432/gammatrix?sslmode=require" \
  -c "DELETE FROM players WHERE tenant_id LIKE '%-test';"

kubectl run cleanup3 --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "postgresql://pgadmin:PASSWORD@nexusgames-staging-psql.postgres.database.azure.com:5432/whitelabelengine?sslmode=require" \
  -c "DELETE FROM tenants WHERE slug LIKE '%-test';"
```

## Why Manual?

The automated PowerShell scripts have issues with:
- Windows path escaping in kubectl cp
- Heredoc syntax in nested PowerShell/bash/kubectl commands
- Special character escaping across multiple shell layers

This manual procedure avoids all those issues by:
- Creating the script directly in the pod's shell
- Using simple heredoc syntax in the pod's sh (not PowerShell)
- Running Node.js directly without complex piping

## Next Steps

1. ✅ Follow steps 1-7 above to seed staging
2. ✅ Verify data was created successfully
3. ✅ Test login with sample credentials
4. ✅ Run integration tests
5. ✅ Document any issues found during testing
