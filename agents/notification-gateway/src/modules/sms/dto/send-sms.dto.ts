import {
  IsString,
  IsOptional,
  IsPhoneNumber,
  IsEnum,
  MaxLength,
  IsNotEmpty,
} from 'class-validator';

export enum SmsMessageType {
  TRANSACTIONAL = 'transactional',
  PROMOTIONAL = 'promotional',
  VERIFICATION = 'verification',
  ALERT = 'alert',
}

export class SendSmsDto {
  @IsString()
  @IsNotEmpty()
  to: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1600) // SMS max with concatenation
  message: string;

  @IsOptional()
  @IsString()
  tenantId?: string;

  @IsOptional()
  @IsString()
  senderId?: string;

  @IsOptional()
  @IsEnum(SmsMessageType)
  messageType?: SmsMessageType;

  @IsOptional()
  @IsString()
  referenceId?: string;
}

export class CheckDeliveryStatusDto {
  @IsString()
  @IsNotEmpty()
  messageId: string;

  @IsOptional()
  @IsString()
  provider?: string;
}

export class BulkSendSmsDto {
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  recipients: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(1600)
  message: string;

  @IsOptional()
  @IsString()
  tenantId?: string;

  @IsOptional()
  @IsString()
  senderId?: string;

  @IsOptional()
  @IsEnum(SmsMessageType)
  messageType?: SmsMessageType;
}
