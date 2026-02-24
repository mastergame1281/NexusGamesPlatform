import { IsString, IsNumber, IsArray, ValidateNested, IsOptional, Min } from 'class-validator';
import { Type, Transform } from 'class-transformer';

// Base request DTO
export class GscCallbackBaseDto {
  @IsString()
  operator_code: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  request_time: number;

  @IsString()
  sign: string;
}

// Balance DTOs
export class BalanceBatchItemDto {
  @IsString()
  member_account: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  product_code: number;

  @IsString()
  @IsOptional()
  currency?: string;

  // GSC sends these extra fields - allow them
  @IsString()
  @IsOptional()
  game_type?: string;

  @IsArray()
  @IsOptional()
  transactions?: any[];
}

export class BalanceRequestDto extends GscCallbackBaseDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BalanceBatchItemDto)
  batch_requests: BalanceBatchItemDto[];

  @IsString()
  currency: string;

  // GSC sends this extra field - allow it
  @IsString()
  @IsOptional()
  game_type?: string;
}

export class BalanceBatchResponseDto {
  member_account: string;
  product_code: number;
  balance: number;
  code: number;
  message: string;
}

export class BalanceResponseDto {
  code: number;
  message: string;
  data: BalanceBatchResponseDto[];
}

// Withdraw DTOs
export class WithdrawTransactionDto {
  @IsString()
  id: string;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  amount: number; // GSC sends negative amounts for withdrawals (e.g. "-10" for a 10 BDT bet)

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  bet_amount?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  valid_bet_amount?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  prize_amount?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  tip_amount?: number;

  @IsString()
  action: string;

  @IsString()
  wager_code: string;

  @IsString()
  wager_status: string;

  @IsString()
  @IsOptional()
  round_id?: string;

  @IsString()
  @IsOptional()
  game_code?: string;

  @IsString()
  @IsOptional()
  wager_type?: string;

  @IsString()
  @IsOptional()
  channel_code?: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  @IsOptional()
  settled_at?: number;

  @IsOptional()
  payload?: any;
}

export class WithdrawBatchItemDto {
  @IsString()
  member_account: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  product_code: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  game_type?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WithdrawTransactionDto)
  transactions: WithdrawTransactionDto[];
}

export class WithdrawRequestDto extends GscCallbackBaseDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WithdrawBatchItemDto)
  batch_requests: WithdrawBatchItemDto[];

  @IsString()
  currency: string;

  @IsString()
  @IsOptional()
  game_type?: string;
}

export class TransactionResultDto {
  id: string;
  code: number;
  message: string;
}

export class WithdrawBatchResponseDto {
  member_account: string;
  product_code: number;
  before_balance: number;
  balance: number;
  code: number;
  message: string;
}

export class WithdrawResponseDto {
  code: number;
  message: string;
  data: WithdrawBatchResponseDto[];
}

// Deposit DTOs
export class DepositTransactionDto {
  @IsString()
  id: string;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  amount: number;

  @IsString()
  action: string;

  @IsString()
  wager_code: string;

  @IsString()
  wager_status: string;

  @IsString()
  @IsOptional()
  round_id?: string;

  @IsString()
  @IsOptional()
  game_code?: string;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  bet_amount?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  valid_bet_amount?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  prize_amount?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @Min(0)
  @IsOptional()
  tip_amount?: number;

  @IsString()
  @IsOptional()
  wager_type?: string;

  @IsString()
  @IsOptional()
  channel_code?: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  @IsOptional()
  settled_at?: number;

  @IsOptional()
  payload?: any;
}

export class DepositBatchItemDto {
  @IsString()
  member_account: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  product_code: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  game_type?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DepositTransactionDto)
  transactions: DepositTransactionDto[];
}

export class DepositRequestDto extends GscCallbackBaseDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DepositBatchItemDto)
  batch_requests: DepositBatchItemDto[];

  @IsString()
  currency: string;

  @IsString()
  @IsOptional()
  game_type?: string;
}

export class DepositBatchResponseDto {
  member_account: string;
  product_code: number;
  before_balance: number;
  balance: number;
  code: number;
  message: string;
}

export class DepositResponseDto {
  code: number;
  message: string;
  data: DepositBatchResponseDto[];
}

// Push Bet Data DTOs - GSC+ API v2.0.5 Section 2.4
export class PushBetDataWagerDto {
  @IsString()
  member_account: string;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  bet_amount: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  valid_bet_amount: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  prize_amount: number;

  @Transform(({ value }) => typeof value === 'string' ? parseFloat(value) : value)
  @IsNumber()
  @IsOptional()
  tip_amount?: number;

  @IsString()
  @IsOptional()
  wager_type?: string;

  @IsString()
  wager_code: string;

  @IsString()
  wager_status: string;

  @IsString()
  @IsOptional()
  round_id?: string;

  @IsString()
  @IsOptional()
  channel_code?: string;

  @IsString()
  @IsOptional()
  game_type?: string;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  @IsOptional()
  settled_at?: number;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  @IsOptional()
  created_at?: number;

  @IsOptional()
  payload?: any;

  @Transform(({ value }) => typeof value === 'string' ? parseInt(value, 10) : value)
  @IsNumber()
  @IsOptional()
  product_code?: number;

  @IsString()
  @IsOptional()
  game_code?: string;

  @IsString()
  @IsOptional()
  currency?: string;
}

export class PushBetDataBatchItemDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushBetDataWagerDto)
  wagers: PushBetDataWagerDto[];
}

export class PushBetDataRequestDto extends GscCallbackBaseDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushBetDataWagerDto)
  wagers: PushBetDataWagerDto[];
}

export class PushBetDataResponseDto {
  code: number;
  message: string;
}
