import { IsString, IsOptional, IsEnum, IsBoolean } from 'class-validator';

export enum PCIDataType {
  PAN = 'PAN',
  CVV = 'CVV',
  CARD_TOKEN = 'CARD_TOKEN',
  EXPIRY_DATE = 'EXPIRY_DATE',
  CARDHOLDER_NAME = 'CARDHOLDER_NAME',
}

export enum PCIAccessAction {
  VIEW = 'VIEW',
  TOKENIZE = 'TOKENIZE',
  DETOKENIZE = 'DETOKENIZE',
  MASK = 'MASK',
  PROCESS = 'PROCESS',
}

export class LogPCIAccessDto {
  @IsString()
  tenantId: string;

  @IsString()
  userId: string;

  @IsOptional()
  @IsString()
  userEmail?: string;

  @IsEnum(PCIDataType)
  dataType: PCIDataType;

  @IsEnum(PCIAccessAction)
  action: PCIAccessAction;

  @IsOptional()
  @IsString()
  resourceId?: string;

  @IsOptional()
  @IsString()
  maskedValue?: string;

  @IsString()
  ipAddress: string;

  @IsOptional()
  @IsString()
  userAgent?: string;

  @IsOptional()
  @IsString()
  requestId?: string;

  @IsOptional()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  accessGranted?: boolean;

  @IsOptional()
  @IsString()
  denialReason?: string;
}

export class MaskPANDto {
  @IsString()
  pan: string;

  @IsOptional()
  @IsString()
  maskChar?: string;
}

export class TokenizeCardDto {
  @IsString()
  pan: string;

  @IsOptional()
  @IsString()
  cvv?: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsOptional()
  @IsString()
  cardholderName?: string;

  @IsString()
  tenantId: string;
}

export class DetokenizeCardDto {
  @IsString()
  token: string;

  @IsString()
  tenantId: string;

  @IsString()
  userId: string;

  @IsString()
  reason: string; // Business justification for detokenization
}

export interface MaskedCard {
  maskedPan: string;
  last4: string;
  first6: string;
  cardBrand?: string;
}

export interface CardToken {
  token: string;
  maskedPan: string;
  last4: string;
  first6: string;
  expiresAt: Date;
  cardBrand?: string;
}

export interface DetokenizedCard {
  pan: string;
  cvv?: string;
  expiryDate?: string;
  cardholderName?: string;
  maskedPan: string;
}
