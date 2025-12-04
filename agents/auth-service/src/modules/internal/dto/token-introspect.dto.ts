import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TokenIntrospectDto {
  @ApiProperty({
    description: 'JWT token to introspect',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class TokenIntrospectResponseDto {
  @ApiProperty({ description: 'Whether the token is valid' })
  valid: boolean;

  @ApiProperty({
    description: 'Token payload if valid',
    required: false,
  })
  payload?: {
    sub: string;
    email: string;
    type: 'player' | 'admin' | 'affiliate' | 'service';
    tenantId: string;
    roles?: string[];
    permissions?: string[];
  };

  @ApiProperty({
    description: 'Error message if invalid',
    required: false,
  })
  error?: string;
}
