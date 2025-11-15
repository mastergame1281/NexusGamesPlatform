import { Module } from '@nestjs/common';
import { AgentService } from './agent.service';
import { AgentCreditService } from './agent-credit.service';
import { AgentController } from './agent.controller';

@Module({
  controllers: [AgentController],
  providers: [AgentService, AgentCreditService],
  exports: [AgentService, AgentCreditService],
})
export class AgentModule {}
