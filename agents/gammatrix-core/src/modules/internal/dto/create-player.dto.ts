import { IsString, IsEmail, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePlayerFromAuthDto {
  @ApiProperty({ description: 'User ID from auth-service (UUID)' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'Player email' })
  @IsEmail()
  email: string;

  @ApiProperty({ description: 'Player username' })
  @IsString()
  username: string;

  @ApiProperty({ description: 'Tenant ID' })
  @IsString()
  tenantId: string;

  @ApiPropertyOptional({ description: 'First name' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ description: 'Last name' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional({ description: 'Country code' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ description: 'Currency (default: USD)' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Affiliate code for attribution' })
  @IsOptional()
  @IsString()
  affiliateCode?: string;

  @ApiPropertyOptional({ description: 'Registration IP address' })
  @IsOptional()
  @IsString()
  registrationIp?: string;
}
