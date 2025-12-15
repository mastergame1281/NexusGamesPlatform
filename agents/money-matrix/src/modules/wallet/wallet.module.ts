import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletsModule } from '../wallets/wallets.module';

/**
 * Wallet Module (singular)
 * Provides the GET /wallet endpoint for frontend compatibility
 *
 * This module imports WalletsModule to reuse the existing service
 * and provides a simplified single-wallet endpoint.
 */
@Module({
  imports: [WalletsModule],
  controllers: [WalletController],
})
export class WalletModule {}
