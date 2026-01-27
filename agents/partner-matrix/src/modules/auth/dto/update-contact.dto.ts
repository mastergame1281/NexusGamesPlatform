import { IsString, IsOptional, IsEmail, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateContactDto {
  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'Contact phone number (10-15 digits, optional + prefix)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid phone number format' })
  contactPhone?: string;

  @ApiPropertyOptional({
    example: 'john.doe@example.com',
    description: 'Contact email address',
  })
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'WhatsApp number (10-15 digits, optional + prefix)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid WhatsApp number format' })
  whatsApp?: string;

  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'Viber number (10-15 digits, optional + prefix)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid Viber number format' })
  viber?: string;
}
