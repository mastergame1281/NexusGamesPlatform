import { Controller, Post, Body, Headers, HttpCode } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

// Seamless wallet callbacks from providers
@ApiTags('wallet')
@Controller('wallet')
export class WalletController {
  @Post('balance')
  @HttpCode(200)
  @ApiOperation({ summary: 'Get player balance (provider callback)' })
  async getBalance(@Body() body: any, @Headers() headers: any) {
    // Validate provider signature
    // Call gammatrix-core wallet service
    return {
      playerId: body.playerId,
      balance: 1000.00,
      currency: body.currency
    };
  }

  @Post('debit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Debit player account (bet)' })
  async debit(@Body() body: any) {
    // Process bet transaction
    return {
      transactionId: body.transactionId,
      balance: 950.00,
      status: 'success'
    };
  }

  @Post('credit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Credit player account (win)' })
  async credit(@Body() body: any) {
    // Process win transaction
    return {
      transactionId: body.transactionId,
      balance: 1050.00,
      status: 'success'
    };
  }

  @Post('refund')
  @HttpCode(200)
  @ApiOperation({ summary: 'Refund transaction' })
  async refund(@Body() body: any) {
    return {
      transactionId: body.transactionId,
      balance: 1000.00,
      status: 'success'
    };
  }
}
