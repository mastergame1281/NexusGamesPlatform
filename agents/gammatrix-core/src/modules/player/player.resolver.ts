import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { PlayerService } from './player.service';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Resolver('Player')
@UseGuards(JwtAuthGuard)
export class PlayerResolver {
  constructor(private playerService: PlayerService) {}

  @Query()
  async player(@Args('id') id: string) {
    return this.playerService.findOne(id);
  }

  @Mutation()
  async updatePlayer(
    @Args('id') id: string,
    @Args('input') input: UpdatePlayerDto,
  ) {
    return this.playerService.update(id, input);
  }
}
