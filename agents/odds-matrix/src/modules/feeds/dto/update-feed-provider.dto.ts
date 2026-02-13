import { PartialType } from '@nestjs/swagger';
import { CreateFeedProviderDto } from './create-feed-provider.dto';

export class UpdateFeedProviderDto extends PartialType(CreateFeedProviderDto) {}
