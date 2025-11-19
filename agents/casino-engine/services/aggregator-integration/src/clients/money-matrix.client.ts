import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface CreateTransactionRequest {
  userId: string;
  type: string;
  amount: number;
  currency: string;
  paymentMethod?: string;
  metadata?: Record<string, any>;
  externalTransactionId?: string;
}

export interface TransactionResponse {
  id: string;
  userId: string;
  type: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface WalletResponse {
  id: string;
  userId: string;
  currency: string;
  balance: number;
  availableBalance: number;
  pendingBalance: number;
}

@Injectable()
export class MoneyMatrixClient implements OnModuleInit {
  private readonly logger = new Logger(MoneyMatrixClient.name);
  private baseUrl: string;

  constructor(
    private httpService: HttpService,
    private configService: ConfigService
  ) {}

  onModuleInit() {
    this.baseUrl = this.configService.get<string>(
      'MONEY_MATRIX_URL',
      'http://localhost:3010'
    );
    this.logger.log(`MoneyMatrix client initialized: ${this.baseUrl}`);
  }

  /**
   * Get player wallet balance
   */
  async getBalance(userId: string, currency: string): Promise<number> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<WalletResponse>(
          `${this.baseUrl}/api/v1/wallets/${userId}`,
          { params: { currency } }
        )
      );
      return response.data.availableBalance;
    } catch (error) {
      this.logger.error(`Failed to get balance for ${userId}`, error);
      throw error;
    }
  }

  /**
   * Debit player wallet (for bets)
   */
  async debit(
    userId: string,
    amount: number,
    currency: string,
    transactionId: string,
    metadata?: Record<string, any>
  ): Promise<TransactionResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<TransactionResponse>(
          `${this.baseUrl}/api/v1/transactions`,
          {
            userId,
            type: 'BET',
            amount,
            currency,
            paymentMethod: 'GSC_AGGREGATOR',
            metadata: {
              ...metadata,
              externalTransactionId: transactionId,
              source: 'GSC'
            }
          }
        )
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to debit ${amount} from ${userId}`, error);
      throw error;
    }
  }

  /**
   * Credit player wallet (for wins)
   */
  async credit(
    userId: string,
    amount: number,
    currency: string,
    transactionId: string,
    metadata?: Record<string, any>
  ): Promise<TransactionResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<TransactionResponse>(
          `${this.baseUrl}/api/v1/transactions`,
          {
            userId,
            type: 'WIN',
            amount,
            currency,
            paymentMethod: 'GSC_AGGREGATOR',
            metadata: {
              ...metadata,
              externalTransactionId: transactionId,
              source: 'GSC'
            }
          }
        )
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to credit ${amount} to ${userId}`, error);
      throw error;
    }
  }

  /**
   * Create generic transaction
   */
  async createTransaction(
    request: CreateTransactionRequest
  ): Promise<TransactionResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<TransactionResponse>(
          `${this.baseUrl}/api/v1/transactions`,
          {
            ...request,
            paymentMethod: request.paymentMethod || 'GSC_AGGREGATOR'
          }
        )
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to create transaction`, error);
      throw error;
    }
  }

  /**
   * Get transaction by ID
   */
  async getTransaction(transactionId: string): Promise<TransactionResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<TransactionResponse>(
          `${this.baseUrl}/api/v1/transactions/${transactionId}`
        )
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to get transaction ${transactionId}`, error);
      throw error;
    }
  }

  /**
   * Refund transaction
   */
  async refund(
    originalTransactionId: string,
    amount: number,
    reason?: string
  ): Promise<TransactionResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<TransactionResponse>(
          `${this.baseUrl}/api/v1/transactions/${originalTransactionId}/refund`,
          { amount, reason }
        )
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to refund transaction ${originalTransactionId}`, error);
      throw error;
    }
  }
}
