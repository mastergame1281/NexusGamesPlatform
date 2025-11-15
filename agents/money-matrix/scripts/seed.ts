import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  entities: ['src/**/*.entity{.ts,.js}'],
  synchronize: false,
});

async function seed() {
  await AppDataSource.initialize();

  console.log('🌱 Seeding database...');

  // Seed payment providers
  await AppDataSource.query(`
    INSERT INTO payment_providers (
      id, code, name, type, status, config,
      "supportedCurrencies", "supportedCountries", "supportedMethods",
      "depositFeePercent", "depositFeeFixed", "withdrawalFeePercent", "withdrawalFeeFixed",
      "minDepositAmount", "maxDepositAmount", "minWithdrawalAmount", "maxWithdrawalAmount",
      priority, "successRate", "avgProcessingTime", "is_active", "created_at", "updated_at"
    ) VALUES
    (
      gen_random_uuid(), 'stripe', 'Stripe', 'card_processor', 'active',
      '{"apiKey":"mock_stripe_key","endpoint":"https://api.stripe.com"}'::jsonb,
      'USD,EUR,GBP', 'US,GB,EU', 'credit_card,debit_card',
      2.9, 0.30, 2.9, 0.30,
      10, 50000, 10, 50000,
      100, 95.5, 2000, true, NOW(), NOW()
    ),
    (
      gen_random_uuid(), 'paypal', 'PayPal', 'wallet', 'active',
      '{"clientId":"mock_paypal_id","secret":"mock_paypal_secret"}'::jsonb,
      'USD,EUR,GBP', 'US,GB,EU,CA', 'paypal_wallet',
      3.4, 0.30, 3.4, 0.30,
      5, 25000, 5, 25000,
      90, 92.0, 3500, true, NOW(), NOW()
    ),
    (
      gen_random_uuid(), 'crypto', 'Crypto Payment Gateway', 'crypto', 'active',
      '{"endpoint":"https://api.crypto.com"}'::jsonb,
      'BTC,ETH,USDT', 'GLOBAL', 'bitcoin,ethereum,usdt',
      1.0, 0, 1.0, 0,
      50, 100000, 50, 100000,
      80, 98.0, 45000, true, NOW(), NOW()
    )
    ON CONFLICT DO NOTHING;
  `);

  console.log('✅ Seeded payment providers');

  // Seed routing rules
  await AppDataSource.query(`
    INSERT INTO routing_rules (
      id, name, priority, strategy, conditions, "providerOrder",
      "cascadeEnabled", "maxCascadeAttempts", "is_active", "created_at", "updated_at"
    )
    SELECT
      gen_random_uuid(), 'Default Card Processing', 1, 'balanced',
      '{"currency":["USD","EUR","GBP"],"paymentMethod":["credit_card","debit_card"]}'::jsonb,
      jsonb_build_array(
        jsonb_build_object('providerId', (SELECT id FROM payment_providers WHERE code='stripe' LIMIT 1)::text, 'weight', 100, 'maxRetries', 2),
        jsonb_build_object('providerId', (SELECT id FROM payment_providers WHERE code='paypal' LIMIT 1)::text, 'weight', 50, 'maxRetries', 1)
      ),
      true, 3, true, NOW(), NOW()
    WHERE NOT EXISTS (SELECT 1 FROM routing_rules WHERE name='Default Card Processing');
  `);

  console.log('✅ Seeded routing rules');

  console.log('🎉 Seeding complete!');

  await AppDataSource.destroy();
}

seed().catch(error => {
  console.error('❌ Seeding failed:', error);
  process.exit(1);
});
