import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { AllocationService } from './allocation.service';

@Controller('allocations')
export class AllocationController {
  constructor(private allocationService: AllocationService) {}

  @Post()
  async allocate(@Body() dto: any) {
    return this.allocationService.allocateFreeRounds(dto);
  }

  @Get('player/:playerId')
  async getPlayerAllocations(@Param('playerId') playerId: string) {
    return this.allocationService.getPlayerAllocations(playerId);
  }

  @Post(':id/use')
  async useRound(@Param('id') id: string, @Body() dto: any) {
    return this.allocationService.useRound(id, dto);
  }
}
