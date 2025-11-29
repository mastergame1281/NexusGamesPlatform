import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPay2LocalProvider1732617600000 implements MigrationInterface {
  name = 'AddPay2LocalProvider1732617600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add BDT to currency enum
    await queryRunner.query(`
      ALTER TYPE "currency_enum" ADD VALUE IF NOT EXISTS 'BDT'
    `);

    // Insert Pay2Local provider
    await queryRunner.query(`
      INSERT INTO "payment_providers" (
        "code",
        "name",
        "type",
        "status",
        "supported_currencies",
        "supported_countries",
        "priority",
        "success_rate",
        "config",
        "metadata"
      ) VALUES (
        'pay2local',
        'Pay2Local',
        'mobile_payment',
        'active',
        'BDT',
        'BD',
        50,
        '95.00',
        '{"baseUrl": "https://api.pay2local.com/api/v1", "supportedBanks": ["Bkash", "Nagad", "Upay", "Rocket"], "serviceTypes": ["p2p_agent", "p2c_qr", "p2c_api"]}',
        '{"region": "Bangladesh", "description": "Bangladesh mobile wallet payments via Bkash, Nagad, Upay, Rocket"}'
      )
      ON CONFLICT ("code") DO NOTHING
    `);

    // Get the provider ID
    const providerResult = await queryRunner.query(`
      SELECT "id" FROM "payment_providers" WHERE "code" = 'pay2local'
    `);

    if (providerResult.length === 0) {
      throw new Error('Pay2Local provider not found after insert');
    }

    const providerId = providerResult[0].id;

    // Insert Bkash payment method
    await queryRunner.query(`
      INSERT INTO "payment_methods" (
        "provider_id",
        "code",
        "name",
        "display_name",
        "description",
        "type",
        "status",
        "supported_currencies",
        "supported_countries",
        "min_deposit",
        "max_deposit",
        "deposit_fee_percent",
        "deposit_fee_fixed",
        "deposit_processing_time",
        "display_order",
        "supports_deposit",
        "supports_withdrawal",
        "requires_kyc",
        "form_fields",
        "metadata"
      ) VALUES (
        '${providerId}',
        'pay2local-bkash',
        'Bkash',
        'Bkash Mobile Wallet',
        'Pay via Bkash mobile wallet',
        'mobile_payment',
        'active',
        'BDT',
        'BD',
        10.00,
        100000.00,
        2.50,
        0.00,
        'Instant',
        10,
        true,
        false,
        false,
        '{"serviceType": {"type": "select", "label": "Service Type", "options": [{"value": "p2c_qr", "label": "QR Code"}, {"value": "p2c_api", "label": "API"}], "default": "p2c_qr"}}',
        '{"bankType": "Bkash", "logo": "https://example.com/bkash-logo.png"}'
      )
      ON CONFLICT ("provider_id", "code") DO NOTHING
    `);

    // Insert Nagad payment method
    await queryRunner.query(`
      INSERT INTO "payment_methods" (
        "provider_id",
        "code",
        "name",
        "display_name",
        "description",
        "type",
        "status",
        "supported_currencies",
        "supported_countries",
        "min_deposit",
        "max_deposit",
        "deposit_fee_percent",
        "deposit_fee_fixed",
        "deposit_processing_time",
        "display_order",
        "supports_deposit",
        "supports_withdrawal",
        "requires_kyc",
        "form_fields",
        "metadata"
      ) VALUES (
        '${providerId}',
        'pay2local-nagad',
        'Nagad',
        'Nagad Mobile Wallet',
        'Pay via Nagad mobile wallet',
        'mobile_payment',
        'active',
        'BDT',
        'BD',
        10.00,
        100000.00,
        2.50,
        0.00,
        'Instant',
        20,
        true,
        false,
        false,
        '{"serviceType": {"type": "select", "label": "Service Type", "options": [{"value": "p2p_agent", "label": "Agent"}, {"value": "p2c_qr", "label": "QR Code"}], "default": "p2p_agent"}}',
        '{"bankType": "Nagad", "logo": "https://example.com/nagad-logo.png"}'
      )
      ON CONFLICT ("provider_id", "code") DO NOTHING
    `);

    // Insert Upay payment method
    await queryRunner.query(`
      INSERT INTO "payment_methods" (
        "provider_id",
        "code",
        "name",
        "display_name",
        "description",
        "type",
        "status",
        "supported_currencies",
        "supported_countries",
        "min_deposit",
        "max_deposit",
        "deposit_fee_percent",
        "deposit_fee_fixed",
        "deposit_processing_time",
        "display_order",
        "supports_deposit",
        "supports_withdrawal",
        "requires_kyc",
        "form_fields",
        "metadata"
      ) VALUES (
        '${providerId}',
        'pay2local-upay',
        'Upay',
        'Upay Mobile Wallet',
        'Pay via Upay mobile wallet',
        'mobile_payment',
        'inactive',
        'BDT',
        'BD',
        10.00,
        100000.00,
        2.50,
        0.00,
        'Instant',
        30,
        true,
        false,
        false,
        '{"serviceType": {"type": "select", "label": "Service Type", "options": [{"value": "p2p_agent", "label": "Agent"}], "default": "p2p_agent"}}',
        '{"bankType": "Upay", "logo": "https://example.com/upay-logo.png", "note": "Currently untested"}'
      )
      ON CONFLICT ("provider_id", "code") DO NOTHING
    `);

    // Insert Rocket payment method
    await queryRunner.query(`
      INSERT INTO "payment_methods" (
        "provider_id",
        "code",
        "name",
        "display_name",
        "description",
        "type",
        "status",
        "supported_currencies",
        "supported_countries",
        "min_deposit",
        "max_deposit",
        "deposit_fee_percent",
        "deposit_fee_fixed",
        "deposit_processing_time",
        "display_order",
        "supports_deposit",
        "supports_withdrawal",
        "requires_kyc",
        "form_fields",
        "metadata"
      ) VALUES (
        '${providerId}',
        'pay2local-rocket',
        'Rocket',
        'Rocket Mobile Wallet',
        'Pay via Rocket mobile wallet',
        'mobile_payment',
        'inactive',
        'BDT',
        'BD',
        10.00,
        100000.00,
        2.50,
        0.00,
        'Instant',
        40,
        true,
        false,
        false,
        '{"serviceType": {"type": "select", "label": "Service Type", "options": [{"value": "p2p_agent", "label": "Agent"}], "default": "p2p_agent"}}',
        '{"bankType": "Rocket", "logo": "https://example.com/rocket-logo.png", "note": "Currently untested"}'
      )
      ON CONFLICT ("provider_id", "code") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Delete payment methods
    await queryRunner.query(`
      DELETE FROM "payment_methods"
      WHERE "code" IN ('pay2local-bkash', 'pay2local-nagad', 'pay2local-upay', 'pay2local-rocket')
    `);

    // Delete provider
    await queryRunner.query(`
      DELETE FROM "payment_providers" WHERE "code" = 'pay2local'
    `);

    // Note: Cannot remove BDT from enum easily in PostgreSQL
    // It will remain but won't cause issues
  }
}
