import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import * as fs from 'fs';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

function ensureUploadsDir() {
  const dir = join(process.cwd(), 'uploads', 'avatars');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeBaseName(name: string) {
  return name.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 60);
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  private getEmail(req: Request) {
    const u: any = (req as any).user; // from JwtStrategy.validate()
    const email = String(u?.email || '').toLowerCase().trim();
    if (!email) throw new UnauthorizedException('Invalid token payload (email missing)');
    return email;
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: Request) {
    const email = this.getEmail(req);
    return this.users.findByEmail(email);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/stats')
  async myStats(@Req() req: Request) {
    const email = this.getEmail(req);
    return this.users.getStats(email);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/doubts')
  async myDoubts(@Req() req: Request) {
    const email = this.getEmail(req);
    return this.users.getDoubtsByUser(email);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/resolved-doubts')
  async myResolvedDoubts(@Req() req: Request) {
    const email = this.getEmail(req);
    return this.users.getResolvedDoubtsByFaculty(email);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/responses')
  async myResponses(@Req() req: Request) {
    const email = this.getEmail(req);
    return this.users.getResponsesByUser(email);
  }

  /**
   * ✅ Upload/replace avatar
   * - expects multipart/form-data field name: "avatar"
   * - returns updated user row
   */
  @UseGuards(JwtAuthGuard)
  @Post('me/avatar')
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: diskStorage({
        destination: (_req, _file, cb) => cb(null, ensureUploadsDir()),
        filename: (_req, file, cb) => {
          const ext = extname(file.originalname).toLowerCase();
          const base = safeBaseName(file.originalname.replace(ext, ''));
          const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          cb(null, `${unique}-${base}${ext}`);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
      fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
          return cb(new BadRequestException('Only image files are allowed!') as any, false);
        }
        cb(null, true);
      },
    }),
  )
  async uploadAvatar(@Req() req: Request, @UploadedFile() file?: Express.Multer.File) {
    const email = this.getEmail(req);
    if (!file) throw new BadRequestException('avatar file is required');

    // ✅ Save as relative URL (frontend can prefix API base if needed)
    const avatarUrl = `/uploads/avatars/${file.filename}`;

    // ✅ Do NOT wrap everything in try/catch -> let Nest show correct errors
    return this.users.updateUser(email, { avatar: avatarUrl });
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  async updateMe(@Req() req: Request, @Body() body: any) {
    const email = this.getEmail(req);
    return this.users.updateUser(email, body);
  }
}
