import { IsString, IsNotEmpty, IsArray, IsOptional, IsEnum, IsInt, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { RoleStatus } from '../entities/role.entity';

export class CreateRoleDto {
  @ApiProperty({ example: 'MODERATOR' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Can moderate content and manage users' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: ['users.read', 'users.write', 'content.moderate'], type: [String] })
  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @ApiPropertyOptional({ enum: RoleStatus, default: RoleStatus.ACTIVE })
  @IsEnum(RoleStatus)
  @IsOptional()
  status?: RoleStatus;
}

export class UpdateRoleDto {
  @ApiPropertyOptional({ example: 'MODERATOR' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 'Can moderate content and manage users' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: ['users.read', 'users.write', 'content.moderate'], type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  permissions?: string[];

  @ApiPropertyOptional({ enum: RoleStatus })
  @IsEnum(RoleStatus)
  @IsOptional()
  status?: RoleStatus;
}

export class ListRolesDto {
  @ApiPropertyOptional({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ example: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  limit?: number = 10;

  @ApiPropertyOptional({ example: 'MODERATOR' })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ enum: RoleStatus })
  @IsEnum(RoleStatus)
  @IsOptional()
  status?: RoleStatus;
}
