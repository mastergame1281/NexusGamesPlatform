import { IsInt, IsNumber, Min, Max, IsArray, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class GenerateRandomNumberDto {
  @ApiProperty({ description: 'Minimum value (inclusive)', example: 1 })
  @IsInt()
  @Min(0)
  min: number;

  @ApiProperty({ description: 'Maximum value (inclusive)', example: 100 })
  @IsInt()
  @Min(0)
  max: number;

  @ApiPropertyOptional({ description: 'Optional session ID for tracking' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'Optional user ID for tracking' })
  @IsOptional()
  @IsString()
  userId?: string;
}

export class GenerateRandomBytesDto {
  @ApiProperty({ description: 'Number of random bytes to generate', example: 32 })
  @IsInt()
  @Min(1)
  @Max(65536)
  length: number;

  @ApiPropertyOptional({ description: 'Optional session ID for tracking' })
  @IsOptional()
  @IsString()
  sessionId?: string;
}

export class ShuffleArrayDto {
  @ApiProperty({ description: 'Array to shuffle', example: [1, 2, 3, 4, 5] })
  @IsArray()
  array: any[];

  @ApiPropertyOptional({ description: 'Optional session ID for tracking' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'Optional user ID for tracking' })
  @IsOptional()
  @IsString()
  userId?: string;
}

export class RandomNumberResponse {
  @ApiProperty({ description: 'Generated random number' })
  value: number;

  @ApiProperty({ description: 'Audit log ID' })
  auditId: string;

  @ApiProperty({ description: 'Timestamp of generation' })
  timestamp: Date;

  @ApiProperty({ description: 'Hash of the result for verification' })
  resultHash: string;
}

export class RandomFloatResponse {
  @ApiProperty({ description: 'Generated random float (0-1)' })
  value: number;

  @ApiProperty({ description: 'Audit log ID' })
  auditId: string;

  @ApiProperty({ description: 'Timestamp of generation' })
  timestamp: Date;

  @ApiProperty({ description: 'Hash of the result for verification' })
  resultHash: string;
}

export class RandomBytesResponse {
  @ApiProperty({ description: 'Generated random bytes (hex encoded)' })
  value: string;

  @ApiProperty({ description: 'Audit log ID' })
  auditId: string;

  @ApiProperty({ description: 'Timestamp of generation' })
  timestamp: Date;

  @ApiProperty({ description: 'Hash of the result for verification' })
  resultHash: string;
}

export class ShuffleArrayResponse {
  @ApiProperty({ description: 'Shuffled array' })
  value: any[];

  @ApiProperty({ description: 'Audit log ID' })
  auditId: string;

  @ApiProperty({ description: 'Timestamp of generation' })
  timestamp: Date;

  @ApiProperty({ description: 'Hash of the result for verification' })
  resultHash: string;
}

export class SeedGenerationResponse {
  @ApiProperty({ description: 'Generated seed (hex encoded)' })
  seed: string;

  @ApiProperty({ description: 'Seed version identifier' })
  version: string;

  @ApiProperty({ description: 'Audit log ID' })
  auditId: string;

  @ApiProperty({ description: 'Timestamp of generation' })
  timestamp: Date;
}
