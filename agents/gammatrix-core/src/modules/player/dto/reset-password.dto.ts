import { IsString, MinLength, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiPropertyOptional({ description: 'Current password (for self-service password change)' })
  @IsOptional()
  @IsString()
  currentPassword?: string;

  @ApiProperty({ description: 'New password for the player', minLength: 6 })
  @IsString()
  @MinLength(6)
  newPassword: string;
}
