-- CreateTable
CREATE TABLE "player_withdrawals" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "withdrawal_date" TIMESTAMP(3) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "player_withdrawals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "player_withdrawals_transaction_id_key" ON "player_withdrawals"("transaction_id");

-- CreateIndex
CREATE INDEX "player_withdrawals_tenant_id_idx" ON "player_withdrawals"("tenant_id");

-- CreateIndex
CREATE INDEX "player_withdrawals_tenant_id_affiliate_id_idx" ON "player_withdrawals"("tenant_id", "affiliate_id");

-- CreateIndex
CREATE INDEX "player_withdrawals_tenant_id_affiliate_id_withdrawal_date_idx" ON "player_withdrawals"("tenant_id", "affiliate_id", "withdrawal_date");

-- CreateIndex
CREATE INDEX "player_withdrawals_player_id_idx" ON "player_withdrawals"("player_id");

-- AddForeignKey
ALTER TABLE "player_withdrawals" ADD CONSTRAINT "player_withdrawals_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player_attribution"("player_id") ON DELETE RESTRICT ON UPDATE CASCADE;
