import { IsString, IsOptional, IsEmail, Matches, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateContactDto {
  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'Contact phone number (10-15 digits, optional + prefix, or empty to clear)',
  })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.contactPhone !== '' && o.contactPhone != null)
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid phone number format' })
  contactPhone?: string;

  @ApiPropertyOptional({
    example: 'john.doe@example.com',
    description: 'Contact email address (or empty to clear)',
  })
  @IsOptional()
  @ValidateIf((o) => o.contactEmail !== '' && o.contactEmail != null)
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'WhatsApp number (10-15 digits, optional + prefix, or empty to clear)',
  })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.whatsApp !== '' && o.whatsApp != null)
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid WhatsApp number format' })
  whatsApp?: string;

  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'Viber number (10-15 digits, optional + prefix, or empty to clear)',
  })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.viber !== '' && o.viber != null)
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid Viber number format' })
  viber?: string;

  @ApiPropertyOptional({
    example: '+8801712345678',
    description: 'Telegram number/username (or empty to clear)',
  })
  @IsOptional()
  @IsString()
  telegram?: string;
}
