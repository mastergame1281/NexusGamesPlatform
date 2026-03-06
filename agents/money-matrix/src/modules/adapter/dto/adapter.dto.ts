import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  Min,
  IsPositive,
  Length,
} from 'class-validator';

/**
 * DTO for crediting a player's wallet (NativePay → Platform adapter)
 * Called by NativePay when a deposit or external credit is confirmed.
 */
export class CreditPlayerDto {
  @IsString()
  @IsNotEmpty()
  player_account_id: string;

  @IsNumber()
  @IsPositive()
  @Min(0.01)
  amount: number;

  @IsString()
  @IsNotEmpty()
  @Length(3, 3)
  currency: string;

  @IsString()
  @IsNotEmpty()
  reference: string;
}

/**
 * DTO for debiting a player's wallet (NativePay → Platform adapter)
 * Called by NativePay to initiate a withdrawal debit.
 */
export class DebitPlayerDto {
  @IsString()
  @IsNotEmpty()
  player_account_id: string;

  @IsNumber()
  @IsPositive()
  @Min(0.01)
  amount: number;

  @IsString()
  @IsNotEmpty()
  @Length(3, 3)
  currency: string;

  @IsString()
  @IsNotEmpty()
  reference: string;
}

/**
 * DTO for notifying that a MobCash withdrawal is complete.
 * Sent by NativePay merchant agent after cash is dispensed.
 */
export class NotifyWithdrawalCompleteDto {
  @IsString()
  @IsNotEmpty()
  merchant_ref: string;

  @IsString()
  @IsNotEmpty()
  agent_ref: string;
}

/**
 * Query DTO for fetching player info by account ID.
 */
export class PlayerInfoQueryDto {
  @IsString()
  @IsNotEmpty()
  player_account_id: string;
}

/**
 * Query DTO for fetching a player's balance by account ID.
 */
export class PlayerBalanceQueryDto {
  @IsString()
  @IsNotEmpty()
  player_account_id: string;
}

/**
 * DTO for initiating a MobCash (cash-out) withdrawal.
 * Player submits from the frontend; platform generates a withdrawal code.
 */
export class PlayerMobCashWithdrawDto {
  @IsNumber()
  @IsPositive()
  @Min(0.01)
  amount: number;

  @IsString()
  @IsOptional()
  @Length(3, 3)
  currency?: string;
}
