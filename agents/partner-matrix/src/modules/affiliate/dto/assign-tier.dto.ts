import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AssignTierDto {
  @ApiProperty({ description: 'The ID of the tier to assign to the affiliate' })
  @IsUUID()
  tierId: string;
}
