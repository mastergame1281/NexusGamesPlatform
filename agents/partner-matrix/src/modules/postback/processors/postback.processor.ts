import { Processor, Process } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { PostbackSenderService } from '../services/postback-sender.service';

/**
 * Bull queue processor for postback jobs
 */
@Processor('postback')
export class PostbackProcessor {
  private readonly logger = new Logger(PostbackProcessor.name);

  constructor(private postbackSender: PostbackSenderService) {}

  @Process('send')
  async processSendPostback(job: Job) {
    this.logger.debug(`Processing postback job ${job.id}`);

    try {
      const result = await this.postbackSender.processPostback(job.data);

      if (result.success) {
        this.logger.log(`Postback sent successfully for affiliate ${job.data.affiliateId}`);
      } else {
        this.logger.warn(`Postback failed for affiliate ${job.data.affiliateId}: ${result.error}`);
      }

      return result;
    } catch (error) {
      this.logger.error(`Error processing postback job ${job.id}`, error);
      throw error;
    }
  }

  @Process('test')
  async processTestPostback(job: Job) {
    this.logger.debug(`Processing test postback job ${job.id}`);

    try {
      const { tenantId, affiliateId, event, testData } = job.data;
      return await this.postbackSender.testPostback(tenantId, affiliateId, event, testData);
    } catch (error) {
      this.logger.error(`Error processing test postback job ${job.id}`, error);
      throw error;
    }
  }
}
