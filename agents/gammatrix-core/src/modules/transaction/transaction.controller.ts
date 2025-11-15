import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TransactionService } from './transaction.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('transactions')
@Controller('transactions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class TransactionController {
  constructor(private transactionService: TransactionService) {}

  @Get('wallet/:walletId')
  @ApiOperation({ summary: 'Get wallet transactions' })
  findByWallet(
    @Param('walletId') walletId: string,
    @Query('limit') limit?: number,
  ) {
    return this.transactionService.findByWallet(walletId, limit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get transaction by ID' })
  findOne(@Param('id') id: string) {
    return this.transactionService.findOne(id);
  }
}
