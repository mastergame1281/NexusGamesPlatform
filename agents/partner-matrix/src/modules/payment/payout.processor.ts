import { Processor, Process, OnQueueActive, OnQueueCompleted, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { PayoutService } from './payout.service';

interface PayoutJobData {
  paymentId: string;
  affiliateId?: string;
  amount?: number;
  paymentMethod?: string;
  retryCount?: number;
}

@Processor('payout-processing')
export class PayoutProcessor {
  private readonly logger = new Logger(PayoutProcessor.name);

  constructor(private readonly payoutService: PayoutService) {}

  @Process('process-payout')
  async handleProcessPayout(job: Job<PayoutJobData>) {
    const { paymentId, retryCount = 0 } = job.data;

    this.logger.log(`Processing payout job ${job.id} for payment ${paymentId} (retry: ${retryCount})`);

    return this.payoutService.processPayoutJob(paymentId, retryCount);
  }

  @OnQueueActive()
  onActive(job: Job<PayoutJobData>) {
    this.logger.debug(`Processing payout job ${job.id} for payment ${job.data.paymentId}`);
  }

  @OnQueueCompleted()
  onCompleted(job: Job<PayoutJobData>, result: any) {
    this.logger.debug(`Completed payout job ${job.id}: success=${result}`);
  }

  @OnQueueFailed()
  onFailed(job: Job<PayoutJobData>, err: Error) {
    this.logger.error(`Failed payout job ${job.id} for payment ${job.data.paymentId}: ${err.message}`);
  }
}
