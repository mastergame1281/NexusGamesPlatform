import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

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
}
