import { IsNotEmpty, IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    example: 'player@example.com',
    description: 'Email or username for login'
  })
  @IsString()
  @IsNotEmpty()
  email: string; // Accepts email or username

  @ApiProperty({ example: 'password123' })
  @IsString()
  @IsNotEmpty()
  password: string;

  @ApiPropertyOptional({
    example: 'sports-bet-365',
    description: 'Tenant ID for multi-tenant login (required for admin login)'
  })
  @IsString()
  @IsOptional()
  tenantId?: string;
}
