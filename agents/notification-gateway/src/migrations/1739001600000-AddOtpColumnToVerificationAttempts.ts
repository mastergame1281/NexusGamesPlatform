import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOtpColumnToVerificationAttempts1739001600000 implements MigrationInterface {
  name = 'AddOtpColumnToVerificationAttempts1739001600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add nullable otp column for self-generated OTP (email via Knock)
    await queryRunner.query(
      `ALTER TABLE "verification_attempts" ADD COLUMN IF NOT EXISTS "otp" varchar(6)`,
    );

    // Make external_id nullable (no Twilio SID for email via Knock)
    await queryRunner.query(
      `ALTER TABLE "verification_attempts" ALTER COLUMN "external_id" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "verification_attempts" DROP COLUMN IF EXISTS "otp"`,
    );

    // Restore NOT NULL on external_id (fill nulls first)
    await queryRunner.query(
      `UPDATE "verification_attempts" SET "external_id" = '' WHERE "external_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "verification_attempts" ALTER COLUMN "external_id" SET NOT NULL`,
    );
  }
}
