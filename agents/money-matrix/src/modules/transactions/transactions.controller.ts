import { Controller, Post, Get, Param, Body, UseGuards, Req, Query } from '@nestjs/common';
import { TransactionService } from './services/transaction.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionService: TransactionService) {}

  @Get()
  async getAllTransactions(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string
  ) {
    return this.transactionService.findAll(
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0
    );
  }

  @Post()
  async createTransaction(@Body() dto: CreateTransactionDto) {
    return this.transactionService.createTransaction(dto);
  }

  @Post(':id/process')
  async processTransaction(@Param('id') id: string) {
    return this.transactionService.processTransaction(id);
  }

  @Get(':id')
  async getTransaction(@Param('id') id: string) {
    return this.transactionService.findById(id);
  }

  @Get('user/:userId')
  async getUserTransactions(@Param('userId') userId: string) {
    return this.transactionService.findByUserId(userId);
  }

  @Get('user/:userId/stats')
  async getUserStats(@Param('userId') userId: string) {
    return this.transactionService.getUserTransactionStats(userId);
  }
}
