import { IsString, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PlayerRegisteredDto {
  @ApiProperty({ description: 'Player ID (UUID)' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Tenant ID' })
  @IsString()
  tenantId: string;

  @ApiPropertyOptional({ description: 'Affiliate code used during registration' })
  @IsOptional()
  @IsString()
  affiliateCode?: string;

  @ApiPropertyOptional({ description: 'Click ID from tracking link' })
  @IsOptional()
  @IsString()
  clickId?: string;

  @ApiPropertyOptional({ description: 'Registration IP address' })
  @IsOptional()
  @IsString()
  registrationIp?: string;

  @ApiPropertyOptional({ description: 'User agent string' })
  @IsOptional()
  @IsString()
  userAgent?: string;

  @ApiPropertyOptional({ description: 'UTM source' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ description: 'UTM medium' })
  @IsOptional()
  @IsString()
  medium?: string;

  @ApiPropertyOptional({ description: 'Campaign name' })
  @IsOptional()
  @IsString()
  campaign?: string;
}
