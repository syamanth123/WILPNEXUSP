import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Query,
  UseInterceptors,
  UploadedFiles,
  BadRequestException,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { DoubtsService } from './doubts.service';
import * as fs from 'fs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

function ensureUploadsDir() {
  const dir = join(process.cwd(), 'uploads');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeBaseName(name: string) {
  return name.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 60);
}

@Controller('doubts')
export class DoubtsController {
  constructor(private readonly doubtsService: DoubtsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'images', maxCount: 10 },
      ],
      {
        storage: diskStorage({
          destination: (_req, _file, cb) => cb(null, ensureUploadsDir()),
          filename: (_req, file, cb) => {
            const ext = extname(file.originalname).toLowerCase();
            const base = safeBaseName(file.originalname.replace(ext, ''));
            const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
            cb(null, `${unique}-${base}${ext}`);
          },
        }),
        limits: { fileSize: 10 * 1024 * 1024 },
        fileFilter: (_req, file, cb) => {
          if (!file.mimetype.startsWith('image/')) {
            return cb(new Error('Only image files are allowed!'), false);
          }
          cb(null, true);
        },
      },
    ),
  )
  async create(
    @UploadedFiles()
    files: {
      image?: Express.Multer.File[];
      images?: Express.Multer.File[];
    },
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    try {
      const single =
        (files?.image && files.image[0]) ||
        (files?.images && files.images[0]) ||
        null;

      const imageUrl = single ? `/uploads/${single.filename}` : null;

      return await this.doubtsService.create(
        {
          ...body,
          imageUrl,
        },
        user,
      );
    } catch (e: any) {
      throw new BadRequestException(e?.message || 'Failed to create doubt');
    }
  }

  // Public context for AI summaries, safe minimal fields
  @Get('context')
  async context(@Query('limit') limit = '50') {
    return this.doubtsService.context(Number(limit) || 50);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@CurrentUser() user: any) {
    return this.doubtsService.findAll(user);
  }

  @UseGuards(JwtAuthGuard)
  @Get('faculty/queue')
  async facultyQueue(@CurrentUser() user: any) {
    return this.doubtsService.facultyQueue(user);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':uuid')
  async findOne(@Param('uuid') uuid: string, @CurrentUser() user: any) {
    return this.doubtsService.findOne(uuid, user);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':uuid')
  async update(@Param('uuid') uuid: string, @Body() body: any) {
    // existing UI uses PATCH for status/faq/collab answer
    return this.doubtsService.updateDoubt(uuid, body);
  }
}
