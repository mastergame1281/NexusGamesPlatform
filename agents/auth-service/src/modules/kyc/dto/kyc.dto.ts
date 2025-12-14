import { IsEnum, IsUUID, IsOptional, IsString, IsInt, Min, Max, IsUrl, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KycVerificationType, KycLevel, KycVerificationStatus } from '../entities/kyc-verification.entity';
import { DocumentType } from '../entities/kyc-document.entity';

/**
 * Initiate KYC Verification DTO
 */
export class InitiateVerificationDto {
  @ApiProperty({ enum: KycVerificationType, description: 'Type of KYC verification' })
  @IsEnum(KycVerificationType)
  verificationType: KycVerificationType;

  @ApiPropertyOptional({ description: 'Callback URL for verification completion' })
  @IsOptional()
  @IsUrl()
  callbackUrl?: string;

  @ApiPropertyOptional({ description: 'Success redirect URL' })
  @IsOptional()
  @IsUrl()
  successUrl?: string;

  @ApiPropertyOptional({ description: 'Error redirect URL' })
  @IsOptional()
  @IsUrl()
  errorUrl?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

/**
 * Submit Document DTO
 */
export class SubmitDocumentDto {
  @ApiProperty({ description: 'Verification ID' })
  @IsUUID()
  verificationId: string;

  @ApiProperty({ enum: DocumentType, description: 'Type of document being submitted' })
  @IsEnum(DocumentType)
  documentType: DocumentType;

  @ApiPropertyOptional({ description: 'File name' })
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional({ description: 'MIME type' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional({ description: 'File size in bytes' })
  @IsOptional()
  @IsInt()
  fileSize?: number;

  @ApiPropertyOptional({ description: 'Pre-signed URL for provider to fetch document' })
  @IsOptional()
  @IsUrl()
  fileUrl?: string;

  @ApiPropertyOptional({ description: 'Base64 encoded file data' })
  @IsOptional()
  @IsString()
  base64Data?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

/**
 * Update Verification Status DTO (Admin/Webhook)
 */
export class UpdateVerificationStatusDto {
  @ApiProperty({ enum: KycVerificationStatus, description: 'New verification status' })
  @IsEnum(KycVerificationStatus)
  status: KycVerificationStatus;

  @ApiPropertyOptional({ description: 'Risk score (0-100)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  riskScore?: number;

  @ApiPropertyOptional({ description: 'Rejection reason if rejected' })
  @IsOptional()
  @IsString()
  rejectionReason?: string;

  @ApiPropertyOptional({ description: 'Provider response data' })
  @IsOptional()
  @IsObject()
  providerResponse?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Review notes' })
  @IsOptional()
  @IsString()
  reviewNotes?: string;
}

/**
 * Check Verification Level DTO
 */
export class CheckVerificationLevelDto {
  @ApiProperty({ enum: KycLevel, description: 'KYC level to check' })
  @IsEnum(KycLevel)
  level: KycLevel;
}

/**
 * PEP Screening DTO
 */
export class PepScreeningDto {
  @ApiProperty({ description: 'First name' })
  @IsString()
  firstName: string;

  @ApiProperty({ description: 'Last name' })
  @IsString()
  lastName: string;

  @ApiPropertyOptional({ description: 'Date of birth (ISO format)' })
  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ description: 'Country code (ISO 3166-1 alpha-3)' })
  @IsOptional()
  @IsString()
  country?: string;
}

/**
 * Sanctions Screening DTO
 */
export class SanctionsScreeningDto {
  @ApiProperty({ description: 'First name' })
  @IsString()
  firstName: string;

  @ApiProperty({ description: 'Last name' })
  @IsString()
  lastName: string;

  @ApiPropertyOptional({ description: 'Date of birth (ISO format)' })
  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ description: 'Country code (ISO 3166-1 alpha-3)' })
  @IsOptional()
  @IsString()
  country?: string;
}

/**
 * Webhook Event DTO
 */
export class WebhookEventDto {
  @ApiProperty({ description: 'Verification ID' })
  @IsString()
  verificationId: string;

  @ApiProperty({ description: 'Event type' })
  @IsString()
  eventType: string;

  @ApiProperty({ enum: KycVerificationStatus, description: 'Verification status' })
  @IsEnum(KycVerificationStatus)
  status: KycVerificationStatus;

  @ApiPropertyOptional({ description: 'Event data' })
  @IsOptional()
  @IsObject()
  data?: Record<string, any>;

  @ApiProperty({ description: 'Timestamp' })
  @IsString()
  timestamp: string;
}

/**
 * Response DTOs
 */
export class VerificationResponseDto {
  @ApiProperty({ description: 'Verification ID' })
  id: string;

  @ApiProperty({ description: 'Player ID' })
  playerId: string;

  @ApiProperty({ enum: KycVerificationType, description: 'Verification type' })
  verificationType: KycVerificationType;

  @ApiProperty({ enum: KycVerificationStatus, description: 'Current status' })
  status: KycVerificationStatus;

  @ApiPropertyOptional({ enum: KycLevel, description: 'KYC level' })
  level?: KycLevel;

  @ApiPropertyOptional({ description: 'Provider name' })
  provider?: string;

  @ApiPropertyOptional({ description: 'Provider verification ID' })
  providerVerificationId?: string;

  @ApiPropertyOptional({ description: 'Risk score' })
  riskScore?: number;

  @ApiPropertyOptional({ description: 'Rejection reason' })
  rejectionReason?: string;

  @ApiPropertyOptional({ description: 'Redirect URL for verification' })
  redirectUrl?: string;

  @ApiProperty({ description: 'Created at' })
  createdAt: Date;

  @ApiProperty({ description: 'Updated at' })
  updatedAt: Date;

  @ApiPropertyOptional({ description: 'Completed at' })
  completedAt?: Date;

  @ApiPropertyOptional({ description: 'Expires at' })
  expiresAt?: Date;
}

export class DocumentResponseDto {
  @ApiProperty({ description: 'Document ID' })
  id: string;

  @ApiProperty({ description: 'Verification ID' })
  verificationId: string;

  @ApiProperty({ enum: DocumentType, description: 'Document type' })
  documentType: DocumentType;

  @ApiProperty({ description: 'Document status' })
  status: string;

  @ApiPropertyOptional({ description: 'Provider document ID' })
  providerDocumentId?: string;

  @ApiPropertyOptional({ description: 'Document number' })
  documentNumber?: string;

  @ApiPropertyOptional({ description: 'Issuing country' })
  issuingCountry?: string;

  @ApiPropertyOptional({ description: 'Expiry date' })
  expiryDate?: Date;

  @ApiPropertyOptional({ description: 'Quality score' })
  qualityScore?: number;

  @ApiProperty({ description: 'Created at' })
  createdAt: Date;
}

export class VerificationStatusResponseDto {
  @ApiProperty({ description: 'Is player verified at the requested level' })
  isVerified: boolean;

  @ApiProperty({ enum: KycLevel, description: 'Current KYC level' })
  currentLevel: KycLevel;

  @ApiProperty({ enum: KycLevel, description: 'Requested level' })
  requestedLevel: KycLevel;

  @ApiPropertyOptional({ description: 'Latest verification' })
  latestVerification?: VerificationResponseDto;
}

export class PepScreeningResponseDto {
  @ApiProperty({ description: 'Is the player a PEP' })
  isPep: boolean;

  @ApiPropertyOptional({ description: 'PEP category' })
  pepCategory?: string;

  @ApiPropertyOptional({ description: 'PEP risk level' })
  pepLevel?: string;

  @ApiPropertyOptional({ description: 'Matching records' })
  matches?: Array<{
    name: string;
    position: string;
    country: string;
    category: string;
    score: number;
  }>;
}

export class SanctionsScreeningResponseDto {
  @ApiProperty({ description: 'Is the player on sanctions list' })
  isSanctioned: boolean;

  @ApiPropertyOptional({ description: 'Matched sanction lists' })
  sanctionLists?: string[];

  @ApiPropertyOptional({ description: 'Matching records' })
  matches?: Array<{
    name: string;
    listName: string;
    country: string;
    reason: string;
    score: number;
  }>;
}
