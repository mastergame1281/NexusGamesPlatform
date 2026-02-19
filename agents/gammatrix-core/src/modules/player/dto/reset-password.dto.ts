import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({ description: 'New password for the player', minLength: 6 })
  @IsString()
  @MinLength(6)
  newPassword: string;
}
