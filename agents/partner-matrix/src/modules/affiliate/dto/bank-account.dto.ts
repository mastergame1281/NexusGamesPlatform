import { IsString, IsEnum, IsOptional, Length, Matches, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum BankAccountType {
  PERSONAL = 'PERSONAL',
  BUSINESS = 'BUSINESS',
}

export enum BankAccountStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  REJECTED = 'REJECTED',
}

export class CreateBankAccountDto {
  @ApiProperty({ enum: BankAccountType })
  @IsEnum(BankAccountType)
  bankType: BankAccountType;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @Length(1, 100)
  bankName: string;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @Length(1, 100)
  branch: string;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @Length(1, 100)
  holderName: string;

  @ApiProperty({ description: '10-20 digits' })
  @IsString()
  @Matches(/^\d{10,20}$/, { message: 'Card number must be 10-20 digits' })
  cardNumber: string;

  @ApiPropertyOptional({ description: 'SWIFT/BIC code' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/, { message: 'Invalid SWIFT code format' })
  swiftCode?: string;
}

export class UpdateBankAccountDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  branch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/, { message: 'Invalid SWIFT code format' })
  swiftCode?: string;
}

export class BankAccountResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  affiliateId: string;

  @ApiProperty({ enum: BankAccountType })
  bankType: BankAccountType;

  @ApiProperty()
  bankName: string;

  @ApiProperty()
  branch: string;

  @ApiProperty()
  holderName: string;

  @ApiProperty({ description: 'Masked card number showing last 4 digits' })
  cardNumber: string;

  @ApiPropertyOptional()
  swiftCode?: string;

  @ApiProperty()
  isPrimary: boolean;

  @ApiProperty({ enum: BankAccountStatus })
  status: BankAccountStatus;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
