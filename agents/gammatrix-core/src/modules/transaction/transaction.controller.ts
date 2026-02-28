import { Controller, Get, Post, Put, Param, Query, Body, UseGuards, HttpCode, HttpStatus, Req, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { TransactionService } from './transaction.service';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import { ServiceOrJwtAuthGuard } from '../../common/guards/service-or-jwt-auth.guard';
import { CreateTransactionDto, UpdateTransactionStatusDto, TransactionQueryDto } from './dto/transaction.dto';
import { TransactionType, TransactionStatus } from './entities/transaction.entity';
import { Request } from 'express';

@ApiTags('transactions')
@Controller('transactions')
@ApiBearerAuth()
export class TransactionController {
  constructor(private transactionService: TransactionService) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  @Get()
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get all transactions (admin)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'type', enum: TransactionType, required: false })
  @ApiQuery({ name: 'status', enum: TransactionStatus, required: false })
  @ApiQuery({ name: 'playerId', required: false, type: String })
  @ApiQuery({ name: 'currency', required: false, type: String })
  @ApiQuery({ name: 'minAmount', required: false, type: Number })
  @ApiQuery({ name: 'maxAmount', required: false, type: Number })
  findAll(
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('type') type: TransactionType,
    @Query('status') status: TransactionStatus,
    @Query('playerId') playerId: string,
    @Query('currency') currency: string,
    @Query('minAmount') minAmount: number,
    @Query('maxAmount') maxAmount: number,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);

    return this.transactionService.findAll({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      startDate,
      endDate,
      type,
      status,
      playerId,
      currency,
      minAmount: minAmount ? Number(minAmount) : undefined,
      maxAmount: maxAmount ? Number(maxAmount) : undefined,
    }, tenantId);
  }

  @Post()
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Create transaction (internal service use)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: true })
  @ApiResponse({ status: 201, description: 'Transaction created' })
  @ApiResponse({ status: 409, description: 'Duplicate transaction (externalId)' })
  create(@Body() dto: CreateTransactionDto) {
    return this.transactionService.createTransaction(dto);
  }

  @Get('wallet/:walletId')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get wallet transactions' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findByWallet(
    @Param('walletId') walletId: string,
    @Query('limit') limit: number,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findByWallet(walletId, tenantId, limit);
  }

  @Get('stats/summary')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get transaction summary stats (admin)' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Transaction summary statistics' })
  getStatsSummary(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getStatsSummary({ startDate, endDate }, tenantId);
  }

  @Get('stats/by-provider')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get transactions grouped by payment provider (admin)' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Transactions by provider' })
  getStatsByProvider(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getStatsByProvider({ startDate, endDate }, tenantId);
  }

  @Get('stats/by-status')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get transactions grouped by status (admin)' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Transactions by status' })
  getStatsByStatus(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getStatsByStatus({ startDate, endDate }, tenantId);
  }

  @Get('stats/volume')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get transaction volume over time (admin)' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'interval', required: false, enum: ['daily', 'weekly', 'monthly'], description: 'Aggregation interval' })
  @ApiResponse({ status: 200, description: 'Transaction volume over time' })
  getStatsVolume(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('interval') interval: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getStatsVolume({ startDate, endDate, interval: interval || 'daily' }, tenantId);
  }

  @Get('player/:playerId')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get player transaction history' })
  @ApiQuery({ name: 'type', enum: TransactionType, required: false })
  @ApiQuery({ name: 'status', enum: TransactionStatus, required: false })
  @ApiQuery({ name: 'from', required: false, type: String, description: 'ISO 8601 date' })
  @ApiQuery({ name: 'to', required: false, type: String, description: 'ISO 8601 date' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  findByPlayer(
    @Param('playerId') playerId: string,
    @Query('type') type: TransactionType,
    @Query('status') status: TransactionStatus,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('limit') limit: number,
    @Query('offset') offset: number,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findByPlayer(playerId, {
      type,
      status,
      from,
      to,
      limit: limit ? Number(limit) : 100,
      offset: offset ? Number(offset) : 0,
    }, tenantId);
  }

  @Get('user/:userId/stats')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get transaction statistics for a user' })
  @ApiResponse({ status: 200, description: 'User transaction statistics' })
  getUserStats(@Param('userId') userId: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getUserStats(userId, tenantId);
  }

  @Get(':id')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get transaction by ID' })
  @ApiResponse({ status: 200, description: 'Transaction found' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  findOne(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findOne(id, tenantId);
  }

  @Put(':id/status')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Update transaction status (internal service use)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: true })
  @ApiResponse({ status: 200, description: 'Status updated' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTransactionStatusDto) {
    return this.transactionService.updateStatus(id, dto);
  }
}
