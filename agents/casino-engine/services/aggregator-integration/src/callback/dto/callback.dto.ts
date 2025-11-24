import { IsString, IsNumber, IsArray, ValidateNested, IsOptional } from 'class-validator';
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

  @IsNumber()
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
  game_code: string;

  @IsString()
  wager_type: string;

  @IsString()
  @IsOptional()
  channel_code?: string;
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
}

export class TransactionResultDto {
  id: string;
  code: number;
  message: string;
}

export class WithdrawBatchResponseDto {
  member_account: string;
  code: number;
  message: string;
  before_balance: number;
  balance: number;
  transaction_results: TransactionResultDto[];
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

  @IsNumber()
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
  game_code: string;

  @IsNumber()
  @IsOptional()
  bet_amount?: number;

  @IsNumber()
  @IsOptional()
  valid_bet_amount?: number;

  @IsNumber()
  @IsOptional()
  prize_amount?: number;

  @IsNumber()
  @IsOptional()
  tip_amount?: number;

  @IsString()
  wager_type: string;

  @IsString()
  @IsOptional()
  channel_code?: string;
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
}

export class DepositBatchResponseDto {
  member_account: string;
  code: number;
  message: string;
  before_balance: number;
  balance: number;
  transaction_results: TransactionResultDto[];
}

export class DepositResponseDto {
  code: number;
  message: string;
  data: DepositBatchResponseDto[];
}

// Push Bet Data DTOs
export class PushBetDataWagerDto {
  @IsString()
  code: string;

  @IsString()
  member_account: string;

  @IsNumber()
  product_code: number;

  @IsString()
  game_code: string;

  @IsString()
  game_type: string;

  @IsString()
  currency: string;

  @IsNumber()
  bet_amount: number;

  @IsNumber()
  valid_bet_amount: number;

  @IsNumber()
  prize_amount: number;

  @IsNumber()
  tip_amount: number;

  @IsString()
  status: string;

  @IsNumber()
  bet_at: number;

  @IsNumber()
  @IsOptional()
  settled_at?: number;

  @IsString()
  @IsOptional()
  round_id?: string;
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
