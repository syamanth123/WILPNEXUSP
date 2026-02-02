import {
  Controller,
  Post,
  Get,
  Body,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { DoubtsService } from './doubts.service';
import * as fs from 'fs';

@Controller('doubts')
export class DoubtsController {
  constructor(private readonly doubtsService: DoubtsService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('image', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          // ✅ Ensure uploads folder exists
          if (!fs.existsSync('./uploads')) fs.mkdirSync('./uploads');
          cb(null, './uploads');
        },
        filename: (_req, file, cb) => {
          const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(
            file.originalname,
          )}`;
          cb(null, unique);
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
      fileFilter: (_req, file, cb) => {
        // ✅ allow images only for Phase 1
        if (!file.mimetype.startsWith('image/')) {
          return cb(new Error('Only image files are allowed!'), false);
        }
        cb(null, true);
      },
    }),
  )
  async create(@UploadedFile() file: Express.Multer.File, @Body() body: any) {
    const imageUrl = file ? `/uploads/${file.filename}` : null;
    return this.doubtsService.create({ ...body, imageUrl });
  }

  @Get()
  async findAll() {
    return this.doubtsService.findAll();
  }
}
