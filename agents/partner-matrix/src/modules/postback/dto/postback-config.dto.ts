import { IsString, IsEnum, IsBoolean, IsOptional, IsObject, IsArray, IsNumber, Min, Max, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PostbackEvent } from '../entities/postback-config.entity';

export class PostbackSecurityConfigDto {
  @IsEnum(['signature', 'token', 'none'])
  type: 'signature' | 'token' | 'none';

  @IsOptional()
  @IsString()
  secret?: string;

  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipWhitelist?: string[];
}

export class PostbackRetryConfigDto {
  @IsNumber()
  @Min(1)
  @Max(10)
  maxAttempts: number = 3;

  @IsNumber()
  @Min(1)
  @Max(10)
  backoffMultiplier: number = 2;

  @IsNumber()
  @Min(1000)
  initialDelay: number = 60000;

  @IsNumber()
  @Min(60000)
  maxDelay: number = 3600000;
}

export class UpdatePostbackConfigDto {
  @IsString()
  url: string;

  @IsEnum(['GET', 'POST'])
  method: 'GET' | 'POST';

  @IsBoolean()
  enabled: boolean;

  @IsArray()
  @IsEnum(PostbackEvent, { each: true })
  events: PostbackEvent[];

  @IsObject()
  parameters: Record<string, string>;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @ValidateNested()
  @Type(() => PostbackSecurityConfigDto)
  securityConfig?: PostbackSecurityConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PostbackRetryConfigDto)
  retryConfig?: PostbackRetryConfigDto;
}

export class TestPostbackDto {
  @IsEnum(PostbackEvent)
  event: PostbackEvent;

  @IsOptional()
  @IsObject()
  testData?: Record<string, any>;
}
