import { Controller, Get, Put, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PlayerService } from './player.service';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('players')
@Controller('players')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PlayerController {
  constructor(private playerService: PlayerService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get player by ID' })
  findOne(@Param('id') id: string) {
    return this.playerService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update player' })
  update(@Param('id') id: string, @Body() dto: UpdatePlayerDto) {
    return this.playerService.update(id, dto);
  }

  @Put(':id/suspend')
  @ApiOperation({ summary: 'Suspend player' })
  suspend(@Param('id') id: string) {
    return this.playerService.suspend(id);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Activate player' })
  activate(@Param('id') id: string) {
    return this.playerService.activate(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete player' })
  delete(@Param('id') id: string) {
    return this.playerService.delete(id);
  }
}
