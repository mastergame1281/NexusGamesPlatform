import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1737158400000 implements MigrationInterface {
  name = 'InitialSchema1737158400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "verification_type_enum" AS ENUM('email', 'sms', 'whatsapp');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "verification_status_enum" AS ENUM('pending', 'approved', 'expired', 'cancelled', 'max_attempts');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "verification_purpose_enum" AS ENUM('registration', 'login_2fa', 'password_reset', 'email_change', 'phone_change', 'withdrawal', 'high_value_action');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // Create notifications table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "playerId" uuid NOT NULL,
        "type" varchar(50) NOT NULL,
        "category" varchar(50) NOT NULL DEFAULT 'transactional',
        "title" varchar(255) NOT NULL,
        "message" text NOT NULL,
        "data" jsonb,
        "isRead" boolean NOT NULL DEFAULT false,
        "readAt" timestamp,
        "isDeferred" boolean NOT NULL DEFAULT false,
        "deferredUntil" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_playerId" ON "notifications" ("playerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_playerId_createdAt" ON "notifications" ("playerId", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_playerId_isRead" ON "notifications" ("playerId", "isRead")`);

    // Create notification_preferences table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notification_preferences" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "playerId" uuid NOT NULL,
        "category" varchar(50) NOT NULL,
        "channel" varchar(20) NOT NULL DEFAULT 'push',
        "enabled" boolean NOT NULL DEFAULT true,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notification_preferences" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_notification_preferences_playerId_category_channel" UNIQUE ("playerId", "category", "channel")
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notification_preferences_playerId" ON "notification_preferences" ("playerId")`);

    // Create marketing_consents table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "marketing_consents" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "playerId" uuid NOT NULL,
        "type" varchar(30) NOT NULL,
        "consented" boolean NOT NULL,
        "ipAddress" varchar(255),
        "userAgent" text,
        "source" varchar(100),
        "createdAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_marketing_consents" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_marketing_consents_playerId" ON "marketing_consents" ("playerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_marketing_consents_playerId_type_createdAt" ON "marketing_consents" ("playerId", "type", "createdAt")`);

    // Create verification_attempts table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "verification_attempts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" varchar(255),
        "contact" varchar(255) NOT NULL,
        "type" "verification_type_enum" NOT NULL,
        "purpose" "verification_purpose_enum" NOT NULL,
        "status" "verification_status_enum" NOT NULL DEFAULT 'pending',
        "external_id" varchar(255) NOT NULL,
        "attempts_count" integer NOT NULL DEFAULT 0,
        "max_attempts" integer NOT NULL DEFAULT 3,
        "expires_at" timestamp NOT NULL,
        "verified_at" timestamp,
        "ip_address" varchar(255),
        "user_agent" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_verification_attempts" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_verification_attempts_userId_status" ON "verification_attempts" ("user_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_verification_attempts_contact_status" ON "verification_attempts" ("contact", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_verification_attempts_externalId" ON "verification_attempts" ("external_id")`);

    // Create verified_contacts table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "verified_contacts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" varchar(255) NOT NULL,
        "contact" varchar(255) NOT NULL,
        "type" "verification_type_enum" NOT NULL,
        "is_primary" boolean NOT NULL DEFAULT false,
        "verified_at" timestamp NOT NULL,
        "last_verified_at" timestamp NOT NULL,
        "verification_count" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_verified_contacts" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_verified_contacts_userId_type" UNIQUE ("user_id", "type")
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_verified_contacts_contact" ON "verified_contacts" ("contact")`);

    // Enable uuid-ossp extension if not exists
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "verified_contacts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "verification_attempts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "marketing_consents"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "notification_preferences"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "verification_purpose_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "verification_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "verification_type_enum"`);
  }
}
