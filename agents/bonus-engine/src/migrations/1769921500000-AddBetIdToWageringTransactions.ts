import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBetIdToWageringTransactions1769921500000 implements MigrationInterface {
    name = 'AddBetIdToWageringTransactions1769921500000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "wagering_transactions" ADD "betId" character varying`);
        await queryRunner.query(`CREATE INDEX "idx_wagering_tx_bet_id" ON "wagering_transactions" ("betId")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."idx_wagering_tx_bet_id"`);
        await queryRunner.query(`ALTER TABLE "wagering_transactions" DROP COLUMN "betId"`);
    }
}
