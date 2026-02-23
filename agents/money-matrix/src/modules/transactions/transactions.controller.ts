import {
  Controller,
  Post,
  Get,
  Put,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  UseGuards,
  Inject,
  Optional,
  ForbiddenException,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { TransactionService } from './services/transaction.service';
import { CreateTransactionDto, RefundTransactionDto } from './dto/create-transaction.dto';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload, JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { Roles } from '@common/guards/roles.guard';
import { ApprovalEngineService } from '@modules/withdrawal-approval/services/approval-engine.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApprovalRule } from '@modules/withdrawal-approval/entities/approval-rule.entity';
import { Request } from 'express';

@ApiTags('Transactions')
@Controller('transactions')
export class TransactionsController {
  private readonly logger = new Logger(TransactionsController.name);

  constructor(private readonly transactionService: TransactionService) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  /**
   * Get current user's transactions
   * GET /api/v1/transactions/me
   * NOTE: Must be defined BEFORE :id route to avoid route conflict
   */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMyTransactions(
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findByUserId(
      user.sub,
      limit ? parseInt(limit, 10) : 50,
      tenantId,
    );
  }

  /**
   * Get current user's transaction statistics
   * GET /api/v1/transactions/me/stats
   */
  @Get('me/stats')
  @HttpCode(HttpStatus.OK)
  async getMyStats(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getUserTransactionStats(user.sub, tenantId);
  }

  /**
   * Get all transactions with pagination
   * GET /api/v1/transactions
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async getAllTransactions(
    @Req() req: Request,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('playerId') playerId?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findAll(
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0,
      playerId,
      tenantId,
    );
  }

  /**
   * Create a new transaction
   * POST /api/v1/transactions
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createTransaction(
    @Body() dto: CreateTransactionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    // ALWAYS override tenantId from JWT — never trust client-provided value
    dto.tenantId = tenantId;
    if (!dto.metadata) {
      dto.metadata = {};
    }
    dto.metadata.tenantId = tenantId;

    return this.transactionService.createTransaction(dto);
  }

  /**
   * Process a pending transaction
   * POST /api/v1/transactions/:id/process
   */
  @Post(':id/process')
  @HttpCode(HttpStatus.OK)
  async processTransaction(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    // Verify transaction belongs to this tenant before processing
    await this.transactionService.findByIdForTenant(id, tenantId);
    return this.transactionService.processTransaction(id, tenantId);
  }

  /**
   * Refund a transaction
   * POST /api/v1/transactions/:id/refund
   */
  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  async refundTransaction(
    @Param('id') id: string,
    @Body() dto: RefundTransactionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    this.logger.log(`Refund request for transaction ${id} by user ${user.sub}`);
    // Verify transaction belongs to this tenant before refunding
    await this.transactionService.findByIdForTenant(id, tenantId);
    return this.transactionService.refundTransaction(id, dto.amount, dto.reason, tenantId);
  }

  /**
   * Cancel a pending transaction
   * POST /api/v1/transactions/:id/cancel
   */
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelTransaction(
    @Param('id') id: string,
    @Req() req: Request,
    @Body('reason') reason?: string,
  ) {
    const tenantId = this.getTenantId(req);
    // Verify transaction belongs to this tenant before cancelling
    await this.transactionService.findByIdForTenant(id, tenantId);
    return this.transactionService.cancelTransaction(id, reason);
  }

  /**
   * Get transaction by ID
   * GET /api/v1/transactions/:id
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async getTransaction(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findByIdForTenant(id, tenantId);
  }

  /**
   * Get transactions for a user
   * GET /api/v1/transactions/user/:userId
   */
  @Get('user/:userId')
  @HttpCode(HttpStatus.OK)
  async getUserTransactions(
    @Param('userId') userId: string,
    @Req() req: Request,
    @Query('limit') limit?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findByUserId(
      userId,
      limit ? parseInt(limit, 10) : 50,
      tenantId,
    );
  }

  /**
   * Get user transaction statistics
   * GET /api/v1/transactions/user/:userId/stats
   */
  @Get('user/:userId/stats')
  @HttpCode(HttpStatus.OK)
  async getUserStats(@Param('userId') userId: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getUserTransactionStats(userId, tenantId);
  }
}

/**
 * Withdrawals Controller - Admin endpoints for withdrawal management
 */
@ApiTags('Withdrawals')
@Controller('withdrawals')
export class WithdrawalsController {
  private readonly logger = new Logger(WithdrawalsController.name);

  constructor(
    private readonly transactionService: TransactionService,
    @Optional() private readonly approvalEngineService?: ApprovalEngineService,
    @Optional() @InjectRepository(ApprovalRule) private readonly ruleRepo?: Repository<ApprovalRule>,
  ) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  /**
   * Get pending withdrawals for approval
   * GET /withdrawals/pending
   */
  @Get('pending')
  @Roles('admin', 'operator')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get pending withdrawals for admin approval' })
  @ApiResponse({ status: 200, description: 'Paginated list of pending withdrawals' })
  @HttpCode(HttpStatus.OK)
  async getPendingWithdrawals(
    @Req() req: Request,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getPendingWithdrawals(
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0,
      tenantId,
    );
  }

  /**
   * Update withdrawal status (approve/reject)
   * PUT /withdrawals/:id/status
   */
  @Put(':id/status')
  @Roles('admin', 'operator')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Approve or reject a pending withdrawal' })
  @ApiResponse({ status: 200, description: 'Withdrawal status updated' })
  @HttpCode(HttpStatus.OK)
  async updateWithdrawalStatus(
    @Param('id') id: string,
    @Body() dto: { status: 'APPROVED' | 'REJECTED'; reason?: string },
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    // Verify withdrawal belongs to this tenant before allowing status update
    await this.transactionService.findByIdForTenant(id, tenantId);
    this.logger.log(`Withdrawal ${id} status update to ${dto.status} by ${user.sub}`);
    return this.transactionService.updateWithdrawalStatus(id, dto.status, user.sub, dto.reason);
  }

  /**
   * Seed default approval rules
   * POST /withdrawals/approval-rules/seed
   */
  @Post('approval-rules/seed')
  @Roles('admin')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Seed default withdrawal approval rules' })
  @ApiResponse({ status: 201, description: 'Default rules seeded' })
  @ApiResponse({ status: 500, description: 'Approval engine not available' })
  async seedApprovalRules(
    @Req() req: Request,
    @Query('createdBy') createdBy?: string,
  ): Promise<{ created: number }> {
    const tenantId = this.getTenantId(req);
    if (!this.approvalEngineService || !this.ruleRepo) {
      throw new Error('Approval engine service not available');
    }

    const defaultRules = this.approvalEngineService.getDefaultRules();
    const rules = defaultRules.map(ruleData =>
      this.ruleRepo!.create({
        ...ruleData,
        tenantId,
        createdBy,
        conditions: [],
        isActive: true,
      }),
    );

    await this.ruleRepo.save(rules);
    return { created: rules.length };
  }

  /**
   * Get withdrawal by ID
   * GET /withdrawals/:id
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get withdrawal details' })
  @HttpCode(HttpStatus.OK)
  async getWithdrawal(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.findByIdForTenant(id, tenantId);
  }
}
