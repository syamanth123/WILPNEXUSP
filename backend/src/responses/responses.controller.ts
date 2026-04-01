import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  ParseUUIDPipe,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { ResponsesService } from './responses.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateResponseDto } from './dto/create-response.dto';
import { Public } from '../auth/public.decorator';

@Controller('doubts/:doubtUuid/responses')
export class ResponsesController {
  constructor(private readonly responsesService: ResponsesService) {}

  // ✅ Public read
  @Public()
  @Get()
  getAll(@Param('doubtUuid', new ParseUUIDPipe()) doubtUuid: string) {
    return this.responsesService.getResponsesForDoubt(doubtUuid);
  }

  // ✅ Create requires login (students + faculty)
  @UseGuards(JwtAuthGuard)
  @Post()
  create(
    @Param('doubtUuid', new ParseUUIDPipe()) doubtUuid: string,
    @Body() dto: CreateResponseDto,
    @Req() req: any,
  ) {
    return this.responsesService.createResponseForDoubt(doubtUuid, dto, req.user);
  }

  /**
   * ✅ Update response:
   * - content edit allowed for owner OR staff (service enforces)
   * - likes/helpful_count allowed (Phase-1) but validated here
   * - IMPORTANT: DO NOT allow is_resolved here (faculty-only endpoint exists)
   */
  @UseGuards(JwtAuthGuard)
  @Patch(':responseUuid')
  updateCountsOrContent(
    @Param('doubtUuid', new ParseUUIDPipe()) doubtUuid: string,
    @Param('responseUuid', new ParseUUIDPipe()) responseUuid: string,
    @Body()
    body: {
      content?: string;
      likes?: number;
      helpful_count?: number;
      is_resolved?: boolean; // blocked here intentionally
    },
    @Req() req: any,
  ) {
    // ✅ prevent bypassing faculty-only resolve endpoint
    if (typeof body?.is_resolved === 'boolean') {
      throw new BadRequestException(
        'Use /resolve endpoint to change is_resolved (faculty-only)',
      );
    }

    // ✅ basic guardrails for counters
    if (typeof body?.likes === 'number' && body.likes < 0) {
      throw new BadRequestException('likes cannot be negative');
    }
    if (typeof body?.helpful_count === 'number' && body.helpful_count < 0) {
      throw new BadRequestException('helpful_count cannot be negative');
    }

    // ✅ only allow known fields
    const allowedKeys = new Set(['content', 'likes', 'helpful_count']);
    for (const k of Object.keys(body || {})) {
      if (!allowedKeys.has(k)) {
        throw new BadRequestException(`Unknown field: ${k}`);
      }
    }

    return this.responsesService.updateResponse(doubtUuid, responseUuid, body, req.user);
  }

  // ✅ Faculty-only verify
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty', 'ta', 'mentor', 'admin')
  @Patch(':responseUuid/verify')
  verify(
    @Param('doubtUuid', new ParseUUIDPipe()) doubtUuid: string,
    @Param('responseUuid', new ParseUUIDPipe()) responseUuid: string,
  ) {
    return this.responsesService.verifyResponse(doubtUuid, responseUuid);
  }

  // ✅ Faculty-only resolve
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty', 'ta', 'mentor', 'admin')
  @Patch(':responseUuid/resolve')
  resolve(
    @Param('doubtUuid', new ParseUUIDPipe()) doubtUuid: string,
    @Param('responseUuid', new ParseUUIDPipe()) responseUuid: string,
  ) {
    return this.responsesService.toggleResolveResponse(doubtUuid, responseUuid);
  }
}
