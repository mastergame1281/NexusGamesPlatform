import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { TransactionService } from './services/transaction.service';
import { CreateTransactionDto, RefundTransactionDto } from './dto/create-transaction.dto';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';

@Controller('transactions')
export class TransactionsController {
  private readonly logger = new Logger(TransactionsController.name);

  constructor(private readonly transactionService: TransactionService) {}

  /**
   * Get current user's transactions
   * GET /api/v1/transactions/me
   * NOTE: Must be defined BEFORE :id route to avoid route conflict
   */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMyTransactions(
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit?: string,
  ) {
    return this.transactionService.findByUserId(
      user.sub,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  /**
   * Get current user's transaction statistics
   * GET /api/v1/transactions/me/stats
   */
  @Get('me/stats')
  @HttpCode(HttpStatus.OK)
  async getMyStats(@CurrentUser() user: JwtPayload) {
    return this.transactionService.getUserTransactionStats(user.sub);
  }

  /**
   * Get all transactions with pagination
   * GET /api/v1/transactions
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async getAllTransactions(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.transactionService.findAll(
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0,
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
  ) {
    // Add tenant info from JWT if not provided
    if (!dto.metadata) {
      dto.metadata = {};
    }
    dto.metadata.tenantId = dto.metadata.tenantId || user.tenantId;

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
  ) {
    return this.transactionService.processTransaction(id, user.tenantId);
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
  ) {
    this.logger.log(`Refund request for transaction ${id} by user ${user.sub}`);
    return this.transactionService.refundTransaction(id, dto.amount, dto.reason, user.tenantId);
  }

  /**
   * Cancel a pending transaction
   * POST /api/v1/transactions/:id/cancel
   */
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelTransaction(
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.transactionService.cancelTransaction(id, reason);
  }

  /**
   * Get transaction by ID
   * GET /api/v1/transactions/:id
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async getTransaction(@Param('id') id: string) {
    return this.transactionService.findById(id);
  }

  /**
   * Get transactions for a user
   * GET /api/v1/transactions/user/:userId
   */
  @Get('user/:userId')
  @HttpCode(HttpStatus.OK)
  async getUserTransactions(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.transactionService.findByUserId(
      userId,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  /**
   * Get user transaction statistics
   * GET /api/v1/transactions/user/:userId/stats
   */
  @Get('user/:userId/stats')
  @HttpCode(HttpStatus.OK)
  async getUserStats(@Param('userId') userId: string) {
    return this.transactionService.getUserTransactionStats(userId);
  }
}
