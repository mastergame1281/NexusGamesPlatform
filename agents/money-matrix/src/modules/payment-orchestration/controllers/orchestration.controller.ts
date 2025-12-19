import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { PaymentOrchestratorService } from '../services/payment-orchestrator.service';
import {
  InitiateDepositDto,
  InitiateWithdrawalDto,
  SelectProviderDto,
  DepositResultDto,
  WithdrawalResultDto,
  ProviderHealthResponseDto,
} from '../dto/orchestration.dto';

@ApiTags('Payment Orchestration')
@Controller('orchestration')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OrchestrationController {
  constructor(
    private readonly orchestrator: PaymentOrchestratorService,
  ) {}

  @Post('deposit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate deposit with smart routing and failover' })
  @ApiResponse({
    status: 200,
    description: 'Deposit initiated successfully',
    type: DepositResultDto,
  })
  async initiateDeposit(
    @Body() dto: InitiateDepositDto,
  ): Promise<DepositResultDto> {
    return this.orchestrator.initiateDeposit(dto);
  }

  @Post('withdrawal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate withdrawal with smart routing and failover' })
  @ApiResponse({
    status: 200,
    description: 'Withdrawal initiated successfully',
    type: WithdrawalResultDto,
  })
  async initiateWithdrawal(
    @Body() dto: InitiateWithdrawalDto,
  ): Promise<WithdrawalResultDto> {
    return this.orchestrator.initiateWithdrawal(dto);
  }

  @Get('deposit-methods')
  @ApiOperation({ summary: 'Get available deposit methods for player' })
  @ApiResponse({
    status: 200,
    description: 'Available deposit methods',
  })
  async getDepositMethods(
    @Query('playerId') playerId: string,
    @Query('tenantId') tenantId: string,
    @Query('amount') amount?: number,
    @Query('currency') currency?: string,
  ) {
    return this.orchestrator.getAvailableDepositMethods(
      playerId,
      tenantId,
      amount,
      currency,
    );
  }

  @Get('withdrawal-methods')
  @ApiOperation({ summary: 'Get available withdrawal methods for player' })
  @ApiResponse({
    status: 200,
    description: 'Available withdrawal methods',
  })
  async getWithdrawalMethods(
    @Query('playerId') playerId: string,
    @Query('tenantId') tenantId: string,
    @Query('amount') amount: number,
    @Query('currency') currency: string,
  ) {
    return this.orchestrator.getAvailableWithdrawalMethods(
      playerId,
      tenantId,
      amount,
      currency,
    );
  }

  @Post('select-provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview provider selection without executing transaction' })
  @ApiResponse({
    status: 200,
    description: 'Provider selection preview',
  })
  async selectProvider(@Body() dto: SelectProviderDto) {
    return this.orchestrator.selectProvider(
      dto.method,
      dto.amount,
      dto.currency,
      dto.country,
      dto.tenantId,
    );
  }

  @Get('provider-health/:providerId')
  @ApiOperation({ summary: 'Get provider health status' })
  @ApiResponse({
    status: 200,
    description: 'Provider health status',
    type: ProviderHealthResponseDto,
  })
  async getProviderHealth(
    @Param('providerId') providerId: string,
  ): Promise<ProviderHealthResponseDto> {
    return this.orchestrator.getProviderHealth(providerId);
  }

  @Post('withdrawal/:withdrawalId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel pending withdrawal' })
  @ApiResponse({
    status: 200,
    description: 'Withdrawal cancelled',
  })
  async cancelWithdrawal(
    @Param('withdrawalId') withdrawalId: string,
    @Query('playerId') playerId: string,
    @Query('tenantId') tenantId: string,
  ) {
    return this.orchestrator.cancelWithdrawal(
      withdrawalId,
      playerId,
      tenantId,
    );
  }
}
