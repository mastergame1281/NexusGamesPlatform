import { Injectable } from '@nestjs/common';
import { GammatrixIntegration } from './gammatrix.integration';
import { CasinoIntegration } from './casino.integration';

@Injectable()
export class IntegrationService {
  constructor(
    private gammatrix: GammatrixIntegration,
    private casino: CasinoIntegration,
  ) {}

  async handlePlayerRegistration(data: any) {
    return this.gammatrix.handlePlayerRegistration(data);
  }

  async handlePlayerActivity(data: any) {
    return this.casino.handlePlayerActivity(data);
  }
}
