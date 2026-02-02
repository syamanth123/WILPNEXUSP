import { Controller, Get, Post, Param, Body, ParseUUIDPipe } from '@nestjs/common';
import { ResponsesService } from './responses.service';

@Controller('doubts/:doubtUuid/responses')
export class ResponsesController {
  constructor(private readonly responsesService: ResponsesService) {}

  @Get()
  getAll(
    @Param('doubtUuid', new ParseUUIDPipe({ version: '4' })) doubtUuid: string,
  ) {
    return this.responsesService.getResponsesForDoubt(doubtUuid);
  }

  @Post()
  create(
    @Param('doubtUuid', new ParseUUIDPipe({ version: '4' })) doubtUuid: string,
    @Body() body: any,
  ) {
    return this.responsesService.createResponseForDoubt(doubtUuid, body);
  }
}
