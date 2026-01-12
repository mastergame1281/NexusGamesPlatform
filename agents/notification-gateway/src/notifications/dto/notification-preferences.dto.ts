import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { NotificationCategory } from '../entities/notification.entity';

export class ChannelPreferenceDto {
  @IsBoolean()
  push: boolean;

  @IsBoolean()
  email: boolean;

  @IsBoolean()
  sms: boolean;
}

export class CategoryPreferenceDto {
  @IsEnum(NotificationCategory)
  category: NotificationCategory;

  @ValidateNested()
  @Type(() => ChannelPreferenceDto)
  channels: ChannelPreferenceDto;
}

export class UpdateNotificationPreferencesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CategoryPreferenceDto)
  preferences: CategoryPreferenceDto[];
}

export class NotificationPreferencesResponseDto {
  playerId: string;
  preferences: {
    category: NotificationCategory;
    channels: {
      push: boolean;
      email: boolean;
      sms: boolean;
    };
  }[];
}

export class QuietHoursPreferenceDto {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  startHour?: number; // 0-23

  @IsOptional()
  endHour?: number; // 0-23

  @IsOptional()
  timezone?: string;
}
