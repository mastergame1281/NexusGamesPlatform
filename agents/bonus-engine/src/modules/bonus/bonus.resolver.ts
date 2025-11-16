import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { BonusService } from './bonus.service';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';

@Resolver(() => Bonus)
export class BonusResolver {
  constructor(private bonusService: BonusService) {}

  @Mutation(() => Bonus)
  async createBonus(@Args('input') dto: CreateBonusDto) {
    return this.bonusService.createBonus(dto);
  }

  @Query(() => [Bonus])
  async bonuses(
    @Args('status', { nullable: true }) status?: BonusStatus,
    @Args('type', { nullable: true }) type?: BonusType,
  ) {
    return this.bonusService.findAll({ status, type });
  }

  @Query(() => Bonus)
  async bonus(@Args('id') id: string) {
    return this.bonusService.findOne(id);
  }

  @Mutation(() => PlayerBonus)
  async claimBonus(@Args('input') dto: ClaimBonusDto) {
    return this.bonusService.claimBonus(dto);
  }

  @Query(() => [PlayerBonus])
  async playerBonuses(
    @Args('playerId') playerId: string,
    @Args('status', { nullable: true }) status?: PlayerBonusStatus,
  ) {
    return this.bonusService.getPlayerBonuses(playerId, status);
  }

  @Mutation(() => PlayerBonus)
  async forfeitBonus(
    @Args('playerBonusId') playerBonusId: string,
    @Args('playerId') playerId: string,
  ) {
    return this.bonusService.forfeitBonus(playerBonusId, playerId);
  }
}
