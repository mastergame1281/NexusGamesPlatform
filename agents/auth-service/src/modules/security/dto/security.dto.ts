import {
  IsString,
  IsNotEmpty,
  MinLength,
  MaxLength,
  IsOptional,
  IsNumber,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Security DTOs - ISO 27001 A.14 Input Validation
 */

export class EncryptDataDto {
  @ApiProperty({
    description: 'Data to encrypt',
    example: 'sensitive information',
  })
  @IsString()
  @IsNotEmpty()
  data: string;

  @ApiPropertyOptional({
    description: 'Optional encryption key (hex)',
    example: 'a'.repeat(64),
  })
  @IsString()
  @IsOptional()
  @MinLength(64)
  @MaxLength(64)
  key?: string;
}

export class DecryptDataDto {
  @ApiProperty({
    description: 'Encrypted data to decrypt',
    example: 'iv:authTag:ciphertext',
  })
  @IsString()
  @IsNotEmpty()
  encryptedData: string;

  @ApiPropertyOptional({
    description: 'Optional decryption key (hex)',
    example: 'a'.repeat(64),
  })
  @IsString()
  @IsOptional()
  @MinLength(64)
  @MaxLength(64)
  key?: string;
}

export class HashDataDto {
  @ApiProperty({
    description: 'Data to hash',
    example: 'sensitive@email.com',
  })
  @IsString()
  @IsNotEmpty()
  data: string;
}

export class ValidatePasswordDto {
  @ApiProperty({
    description: 'Password to validate',
    example: 'SecureP@ssw0rd123',
    minLength: 12,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(12)
  password: string;
}

export class GeneratePasswordDto {
  @ApiPropertyOptional({
    description: 'Password length',
    example: 16,
    minimum: 12,
    maximum: 128,
    default: 16,
  })
  @IsNumber()
  @IsOptional()
  length?: number = 16;
}

export class BlacklistTokenDto {
  @ApiProperty({
    description: 'JWT token ID (jti claim)',
    example: 'uuid-v4-token-id',
  })
  @IsString()
  @IsNotEmpty()
  tokenId: string;

  @ApiProperty({
    description: 'Token expiration time in seconds',
    example: 900,
  })
  @IsNumber()
  expiresIn: number;

  @ApiPropertyOptional({
    description: 'Reason for blacklisting',
    example: 'User logout',
  })
  @IsString()
  @IsOptional()
  reason?: string;
}

export class CheckTokenDto {
  @ApiProperty({
    description: 'JWT token ID to check',
    example: 'uuid-v4-token-id',
  })
  @IsString()
  @IsNotEmpty()
  tokenId: string;
}

export class BlacklistUserTokensDto {
  @ApiProperty({
    description: 'User ID',
    example: 'uuid-v4-user-id',
  })
  @IsString()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({
    description: 'Reason for revocation',
    example: 'Account suspended',
  })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class RegisterSessionDto {
  @ApiProperty({
    description: 'User ID',
    example: 'uuid-v4-user-id',
  })
  @IsString()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({
    description: 'Session ID',
    example: 'uuid-v4-session-id',
  })
  @IsString()
  @IsNotEmpty()
  sessionId: string;

  @ApiProperty({
    description: 'JWT token ID',
    example: 'uuid-v4-token-id',
  })
  @IsString()
  @IsNotEmpty()
  tokenId: string;

  @ApiProperty({
    description: 'Session expiration in seconds',
    example: 3600,
  })
  @IsNumber()
  expiresIn: number;

  @ApiPropertyOptional({
    description: 'Additional session metadata',
  })
  @IsOptional()
  metadata?: any;
}

export class RemoveSessionDto {
  @ApiProperty({
    description: 'User ID',
    example: 'uuid-v4-user-id',
  })
  @IsString()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({
    description: 'Session ID',
    example: 'uuid-v4-session-id',
  })
  @IsString()
  @IsNotEmpty()
  sessionId: string;
}

export enum SecurityEventType {
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  TOKEN_BLACKLISTED = 'TOKEN_BLACKLISTED',
  INVALID_TOKEN = 'INVALID_TOKEN',
  PASSWORD_COMPLEXITY_FAILED = 'PASSWORD_COMPLEXITY_FAILED',
  ENCRYPTION_ERROR = 'ENCRYPTION_ERROR',
  DECRYPTION_ERROR = 'DECRYPTION_ERROR',
  SESSION_TERMINATED = 'SESSION_TERMINATED',
}

export class SecurityEventDto {
  @ApiProperty({
    description: 'Event type',
    enum: SecurityEventType,
    example: SecurityEventType.RATE_LIMIT_EXCEEDED,
  })
  @IsEnum(SecurityEventType)
  type: SecurityEventType;

  @ApiProperty({
    description: 'Event timestamp',
    example: '2025-12-15T00:00:00Z',
  })
  timestamp: string;

  @ApiProperty({
    description: 'User or IP identifier',
    example: 'user:uuid-v4',
  })
  @IsString()
  @IsNotEmpty()
  identifier: string;

  @ApiPropertyOptional({
    description: 'Additional event details',
  })
  @IsOptional()
  details?: any;
}

export class EncryptionKeyRotationDto {
  @ApiProperty({
    description: 'New master encryption key (64 hex characters)',
    example: 'a'.repeat(64),
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(64)
  @MaxLength(64)
  newKey: string;
}

export class HmacDto {
  @ApiProperty({
    description: 'Data to sign or verify',
    example: 'message to sign',
  })
  @IsString()
  @IsNotEmpty()
  data: string;

  @ApiProperty({
    description: 'Secret key for HMAC',
    example: 'shared-secret-key',
  })
  @IsString()
  @IsNotEmpty()
  secret: string;

  @ApiPropertyOptional({
    description: 'HMAC signature (for verification)',
    example: 'hex-encoded-signature',
  })
  @IsString()
  @IsOptional()
  signature?: string;
}
