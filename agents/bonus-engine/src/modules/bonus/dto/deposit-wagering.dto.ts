import { IsString, IsUUID, IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDepositWageringDto {
  @ApiProperty({ description: 'Player UUID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Tenant ID' })
  @IsString()
  tenantId: string;

  @ApiProperty({ description: 'Unique deposit ID for idempotency' })
  @IsString()
  depositId: string;

  @ApiProperty({ description: 'Deposit amount' })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({ description: 'Currency code' })
  @IsString()
  currency: string;
}

export class DepositWageringResponseDto {
  @ApiProperty({ description: 'ID of the deposit wagering record' })
  depositWageringId: string;

  @ApiProperty({ description: 'Wagering amount required (1x deposit)' })
  wageringRequired: number;
}
