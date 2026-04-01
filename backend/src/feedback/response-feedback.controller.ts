import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { FeedbackService } from './feedback.service';
import { Public } from '../auth/public.decorator';

@Public()
@Controller('responses/:responseUuid/feedback')
export class ResponseFeedbackController {
  constructor(private readonly service: FeedbackService) {}

  @Post()
  create(
    @Param('responseUuid', new ParseUUIDPipe()) responseUuid: string,
    @Body() dto: { rating: number; comment?: string },
  ) {
    return this.service.createResponseFeedback(responseUuid, dto);
  }

  @Get()
  list(@Param('responseUuid', new ParseUUIDPipe()) responseUuid: string) {
    return this.service.listResponseFeedback(responseUuid);
  }
}
