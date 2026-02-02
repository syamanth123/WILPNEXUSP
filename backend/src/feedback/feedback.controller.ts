import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { FeedbackService } from './feedback.service';

@Controller('feedback')
export class FeedbackController {
  constructor(private readonly service: FeedbackService) {}

  @Post()
  create(@Body() dto: { userEmail?: string; category: string; content: string; rating: number }) {
    return this.service.create(dto);
  }

  @Get()
  list(@Query('userEmail') userEmail?: string) {
    return this.service.list(userEmail);
  }
}
