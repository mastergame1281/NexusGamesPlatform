import { IsString, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum KycDocumentType {
  PASSPORT = 'PASSPORT',
  NATIONAL_ID = 'NATIONAL_ID',
  DRIVERS_LICENSE = 'DRIVERS_LICENSE',
  UTILITY_BILL = 'UTILITY_BILL',
  BANK_STATEMENT = 'BANK_STATEMENT',
  COMPANY_REGISTRATION = 'COMPANY_REGISTRATION',
  TAX_CERTIFICATE = 'TAX_CERTIFICATE',
  PROOF_OF_ADDRESS = 'PROOF_OF_ADDRESS',
  OTHER = 'OTHER',
}

export class UploadKycDto {
  @ApiProperty({
    enum: KycDocumentType,
    description: 'Type of KYC document being uploaded',
    example: KycDocumentType.PASSPORT,
  })
  @IsEnum(KycDocumentType)
  documentType: KycDocumentType;
}

export class KycDocumentResponseDto {
  @ApiProperty({ description: 'Unique document ID' })
  id: string;

  @ApiProperty({ enum: KycDocumentType })
  documentType: KycDocumentType;

  @ApiProperty({ description: 'URL to access the document' })
  url: string;

  @ApiProperty({ description: 'Original filename' })
  filename: string;

  @ApiProperty({ description: 'File size in bytes' })
  size: number;

  @ApiProperty({ description: 'MIME type of the file' })
  mimeType: string;

  @ApiProperty({ description: 'Document status' })
  status: 'pending' | 'approved' | 'rejected';

  @ApiProperty({ description: 'Upload timestamp' })
  uploadedAt: Date;
}
