import { IsString, IsNumber, IsOptional, IsObject, IsEnum, Min, Max, IsUUID, IsIP, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PaymentMethodType } from '../types';

export class InitiateDepositDto {
  @ApiProperty({ example: 'player-uuid-123' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ example: 'default', description: 'Tenant ID (UUID or string identifier)' })
  @IsString()
  tenantId: string;

  @ApiProperty({ example: 100.00 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'USD' })
  @IsString()
  currency: string;

  @ApiProperty({ example: 'card' })
  @IsString()
  method: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  methodDetails?: {
    cardToken?: string;
    ewalletEmail?: string;
    bankAccount?: string;
    cryptoAddress?: string;
  };

  @ApiProperty({ example: 'https://example.com/return' })
  @IsString()
  returnUrl: string;

  @ApiProperty({ example: '192.168.1.1' })
  @IsIP()
  ipAddress: string;

  @ApiProperty({ example: 'Mozilla/5.0...' })
  @IsString()
  userAgent: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceFingerprint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, string>;
}

export class WithdrawalDestinationDto {
  @ApiProperty({ example: 'card' })
  @IsString()
  type: PaymentMethodType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cardToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cardLast4?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ewalletEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ewalletId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iban?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  swift?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  routingNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cryptoAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cryptoNetwork?: string;
}

export class InitiateWithdrawalDto {
  @ApiProperty({ example: 'player-uuid-123' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ example: 'default', description: 'Tenant ID (UUID or string identifier)' })
  @IsString()
  tenantId: string;

  @ApiProperty({ example: 100.00 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'USD' })
  @IsString()
  currency: string;

  @ApiProperty({ example: 'card' })
  @IsString()
  method: string;

  @ApiProperty({ type: WithdrawalDestinationDto })
  @IsObject()
  destination: WithdrawalDestinationDto;

  @ApiProperty({ example: '192.168.1.1' })
  @IsIP()
  ipAddress: string;
}

export class SelectProviderDto {
  @ApiProperty({ example: 'card' })
  @IsString()
  method: string;

  @ApiProperty({ example: 100.00 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'USD' })
  @IsString()
  currency: string;

  @ApiProperty({ example: 'US' })
  @IsString()
  country: string;

  @ApiProperty({ example: 'default', description: 'Tenant ID (UUID or string identifier)' })
  @IsString()
  tenantId: string;
}

export class CreateRoutingRuleDto {
  @ApiProperty({ example: 'default', description: 'Tenant ID (UUID or string identifier)' })
  @IsString()
  tenantId: string;

  @ApiProperty({ example: 'High-value transactions to primary provider' })
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'amount_range' })
  @IsString()
  conditionType: string;

  @ApiProperty()
  @IsObject()
  conditionConfig: object;

  @ApiProperty({ example: 'prefer_provider' })
  @IsString()
  action: string;

  @ApiProperty()
  @IsObject()
  actionConfig: object;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  priority?: number;
}

export class UpdateRoutingRuleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  conditionConfig?: object;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  actionConfig?: object;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  isEnabled?: boolean;
}

export class ProviderHealthResponseDto {
  @ApiProperty()
  provider: string;

  @ApiProperty()
  status: 'healthy' | 'degraded' | 'down';

  @ApiProperty()
  successRate24h: number;

  @ApiProperty()
  avgResponseTime: number;

  @ApiPropertyOptional()
  lastSuccessfulTransaction?: Date;

  @ApiPropertyOptional()
  lastError?: string;
}

export class RoutingDecisionResponseDto {
  @ApiProperty()
  selectedProvider: string;

  @ApiProperty()
  providerId: string;

  @ApiProperty()
  reason: string[];

  @ApiProperty()
  score: number;

  @ApiProperty()
  alternativeProviders: string[];

  @ApiProperty()
  decisionTime: Date;

  @ApiProperty()
  routingRulesApplied: string[];
}

export class DepositResultDto {
  @ApiProperty()
  transactionId: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  provider: string;

  @ApiPropertyOptional()
  redirectUrl?: string;

  @ApiPropertyOptional()
  qrCode?: string;

  @ApiPropertyOptional()
  requiresSCA?: boolean;

  @ApiProperty({ type: RoutingDecisionResponseDto })
  routingDecision: RoutingDecisionResponseDto;
}

export class WithdrawalResultDto {
  @ApiProperty()
  withdrawalId: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  currency: string;

  @ApiPropertyOptional()
  estimatedArrival?: Date;

  @ApiProperty()
  provider: string;

  @ApiProperty()
  requiresApproval: boolean;

  @ApiProperty({ type: RoutingDecisionResponseDto })
  routingDecision: RoutingDecisionResponseDto;
}
