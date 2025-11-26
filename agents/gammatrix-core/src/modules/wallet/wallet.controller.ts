import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { WalletService } from './wallet.service';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';

@ApiTags('wallets')
@Controller('wallets')
@UseGuards(ServiceAuthGuard)
@ApiBearerAuth()
@ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: false })
export class WalletController {
  constructor(private walletService: WalletService) {}

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player wallets' })
  findByPlayer(@Param('playerId') playerId: string) {
    return this.walletService.findByPlayer(playerId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get wallet by ID' })
  findOne(@Param('id') id: string) {
    return this.walletService.findOne(id);
  }

  @Get(':id/balance')
  @ApiOperation({ summary: 'Get wallet balance' })
  getBalance(@Param('id') id: string) {
    return this.walletService.getBalance(id);
  }

  @Post(':id/reserve')
  @ApiOperation({ summary: 'Reserve funds' })
  reserve(@Param('id') id: string, @Body('amount') amount: number) {
    return this.walletService.reserve(id, amount);
  }

  @Post(':id/release')
  @ApiOperation({ summary: 'Release reserved funds' })
  release(@Param('id') id: string, @Body('amount') amount: number) {
    return this.walletService.release(id, amount);
  }
}
