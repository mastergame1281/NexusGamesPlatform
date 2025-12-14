import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsEnum,
  IsNumber,
  IsOptional,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { RealityCheckStatus } from '../entities/reality-check.entity';

export enum RealityCheckInterval {
  FIFTEEN_MINUTES = 15,
  THIRTY_MINUTES = 30,
  SIXTY_MINUTES = 60,
}

export class StartSessionDto {
  @ApiPropertyOptional({
    description: 'IP address of the player',
    example: '192.168.1.1',
  })
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @ApiPropertyOptional({
    description: 'User agent of the player',
    example: 'Mozilla/5.0...',
  })
  @IsOptional()
  @IsString()
  userAgent?: string;

  @ApiPropertyOptional({
    description: 'Additional metadata',
    example: { device: 'mobile' },
  })
  @IsOptional()
  metadata?: Record<string, any>;
}

export class EndSessionDto {
  @ApiProperty({
    description: 'Session ID to end',
    example: 'session-uuid',
  })
  @IsString()
  sessionId: string;
}

export class SetIntervalDto {
  @ApiProperty({
    description: 'Reality check interval in minutes (15, 30, or 60)',
    enum: RealityCheckInterval,
    example: 30,
  })
  @IsNumber()
  @IsEnum(RealityCheckInterval)
  intervalMinutes: RealityCheckInterval;
}

export class AcknowledgeCheckDto {
  @ApiProperty({
    description: 'Reality check ID to acknowledge',
    example: 'check-uuid',
  })
  @IsString()
  checkId: string;

  @ApiPropertyOptional({
    description: 'Player wants to continue playing',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  continueSession?: boolean;
}

export class RealityCheckDataDto {
  @ApiProperty({
    description: 'Current session ID',
    example: 'session-uuid',
  })
  sessionId: string;

  @ApiProperty({
    description: 'Session start time',
    example: '2024-12-14T10:00:00Z',
  })
  startTime: Date;

  @ApiProperty({
    description: 'Session duration in minutes',
    example: 45,
  })
  sessionDurationMinutes: number;

  @ApiProperty({
    description: 'Session duration formatted (HH:MM:SS)',
    example: '00:45:23',
  })
  sessionDuration: string;

  @ApiProperty({
    description: 'Total amount wagered',
    example: '1250.50',
  })
  totalWagered: string;

  @ApiProperty({
    description: 'Total amount won',
    example: '980.25',
  })
  totalWon: string;

  @ApiProperty({
    description: 'Net result (won - wagered)',
    example: '-270.25',
  })
  netResult: string;

  @ApiProperty({
    description: 'Number of wagers placed',
    example: 42,
  })
  wagerCount: number;

  @ApiProperty({
    description: 'Number of reality checks shown this session',
    example: 2,
  })
  realityChecksShown: number;

  @ApiProperty({
    description: 'Last reality check timestamp',
    example: '2024-12-14T10:30:00Z',
  })
  lastRealityCheck: Date | null;

  @ApiProperty({
    description: 'Whether a reality check should be shown now',
    example: false,
  })
  shouldShowCheck: boolean;

  @ApiProperty({
    description: 'Player reality check interval preference (minutes)',
    example: 30,
  })
  intervalMinutes: number;
}

export class RealityCheckResponseDto {
  @ApiProperty({
    description: 'Check ID',
    example: 'check-uuid',
  })
  id: string;

  @ApiProperty({
    description: 'Unique check identifier',
    example: 'rc-uuid',
  })
  checkId: string;

  @ApiProperty({
    description: 'Session ID',
    example: 'session-uuid',
  })
  sessionId: string;

  @ApiProperty({
    description: 'Reality check status',
    enum: RealityCheckStatus,
    example: RealityCheckStatus.PENDING,
  })
  status: RealityCheckStatus;

  @ApiProperty({
    description: 'Interval in minutes',
    example: 30,
  })
  intervalMinutes: number;

  @ApiProperty({
    description: 'Session duration in minutes',
    example: 30,
  })
  sessionDurationMinutes: number;

  @ApiProperty({
    description: 'Data displayed to player',
  })
  displayedData: {
    sessionDuration: string;
    totalWagered: string;
    totalWon: string;
    netResult: string;
    wagerCount: number;
  };

  @ApiPropertyOptional({
    description: 'When check was acknowledged',
  })
  acknowledgedAt?: Date | null;

  @ApiProperty({
    description: 'When check was created',
  })
  createdAt: Date;
}

export class PlayerSessionResponseDto {
  @ApiProperty({
    description: 'Session ID',
    example: 'session-uuid',
  })
  id: string;

  @ApiProperty({
    description: 'Unique session identifier',
    example: 'ps-uuid',
  })
  sessionId: string;

  @ApiProperty({
    description: 'Player ID',
    example: 'player-uuid',
  })
  playerId: string;

  @ApiProperty({
    description: 'Session start time',
  })
  startTime: Date;

  @ApiPropertyOptional({
    description: 'Session end time',
  })
  endTime?: Date | null;

  @ApiProperty({
    description: 'Whether session is active',
    example: true,
  })
  isActive: boolean;

  @ApiProperty({
    description: 'Total wagered in session',
    example: '1250.50',
  })
  totalWagered: string;

  @ApiProperty({
    description: 'Total won in session',
    example: '980.25',
  })
  totalWon: string;

  @ApiProperty({
    description: 'Net result',
    example: '-270.25',
  })
  netResult: string;

  @ApiProperty({
    description: 'Number of wagers',
    example: 42,
  })
  wagerCount: number;

  @ApiProperty({
    description: 'Reality checks shown',
    example: 2,
  })
  realityChecksShown: number;

  @ApiPropertyOptional({
    description: 'Last reality check time',
  })
  lastRealityCheck?: Date | null;
}

export class ShouldShowCheckResponseDto {
  @ApiProperty({
    description: 'Whether a reality check should be shown',
    example: false,
  })
  shouldShow: boolean;

  @ApiProperty({
    description: 'Current session ID (if active)',
    example: 'session-uuid',
  })
  sessionId: string | null;

  @ApiProperty({
    description: 'Minutes since last check (if applicable)',
    example: 28,
  })
  minutesSinceLastCheck: number | null;

  @ApiProperty({
    description: 'Player interval preference (minutes)',
    example: 30,
  })
  intervalMinutes: number;

  @ApiPropertyOptional({
    description: 'Reason why check should not be shown',
    example: 'No active session',
  })
  reason?: string;
}
