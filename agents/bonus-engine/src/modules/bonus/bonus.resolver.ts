import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { BonusService } from './bonus.service';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { UpdateBonusDto } from './dto/update-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { BonusFiltersInput } from './dto/bonus-filters.dto';
import { PlayerBonusFiltersInput } from './dto/player-bonus-filters.dto';

@Resolver(() => Bonus)
export class BonusResolver {
  constructor(private bonusService: BonusService) {}

  @Mutation(() => Bonus)
  async createBonus(@Args('input') dto: CreateBonusDto) {
    return this.bonusService.createBonus(dto);
  }

  @Query(() => [Bonus])
  async bonuses(@Args('filters', { type: () => BonusFiltersInput, nullable: true }) filters?: BonusFiltersInput) {
    if (!filters) {
      return this.bonusService.findAll({});
    }

    return this.bonusService.findAll({
      status: filters.status as BonusStatus,
      type: filters.type as BonusType,
    });
  }

  @Query(() => Bonus)
  async bonus(@Args('id') id: string) {
    return this.bonusService.findOne(id);
  }

  @Mutation(() => Bonus)
  async updateBonus(
    @Args('id') id: string,
    @Args('input') dto: UpdateBonusDto,
  ) {
    return this.bonusService.updateBonus(id, dto);
  }

  @Mutation(() => PlayerBonus)
  async claimBonus(@Args('input') dto: ClaimBonusDto) {
    return this.bonusService.claimBonus(dto);
  }

  @Query(() => [PlayerBonus])
  async playerBonuses(@Args('filters', { type: () => PlayerBonusFiltersInput }) filters: PlayerBonusFiltersInput) {
    return this.bonusService.getPlayerBonuses(
      filters.playerId,
      filters.status ? (filters.status as PlayerBonusStatus) : undefined
    );
  }

  @Mutation(() => PlayerBonus)
  async forfeitBonus(
    @Args('playerBonusId') playerBonusId: string,
    @Args('playerId') playerId: string,
  ) {
    return this.bonusService.forfeitBonus(playerBonusId, playerId);
  }
}
