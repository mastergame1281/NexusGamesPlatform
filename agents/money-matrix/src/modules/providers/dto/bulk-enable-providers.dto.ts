import { IsString, IsObject, IsBoolean, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class ProviderConfigItem {
  @ApiProperty({ description: 'Provider ID from global catalog' })
  @IsString()
  providerId: string;

  @ApiProperty({ description: 'Provider credentials (will be encrypted)' })
  @IsObject()
  credentials: Record<string, string>;

  @ApiPropertyOptional({ description: 'Additional provider configuration' })
  @IsObject()
  @IsOptional()
  config?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Set as default provider for tenant' })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}

export class BulkEnableProvidersDto {
  @ApiProperty({ description: 'Array of provider configurations', type: [ProviderConfigItem] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProviderConfigItem)
  providers: ProviderConfigItem[];
}
