import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { FeedbackService } from './feedback.service';
import { Public } from '../auth/public.decorator';

@Public()
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly service: FeedbackService) {}

  @Post()
  create(
    @Body()
    dto: { userEmail?: string; category: string; content: string; rating: number },
  ) {
    return this.service.createGeneral(dto);
  }

  @Get()
  list(@Query('userEmail') userEmail?: string) {
    return this.service.listGeneral(userEmail);
  }
}
