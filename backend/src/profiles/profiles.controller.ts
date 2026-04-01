import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { extname, join } from "path";
import { ProfilesService } from "./profiles.service";

const avatarStorage = diskStorage({
  destination: join(process.cwd(), "uploads", "avatars"),
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname);
    cb(null, `${Date.now()}${ext}`);
  },
});

@Controller("profiles")
export class ProfilesController {
  constructor(private readonly svc: ProfilesService) {}

  @Get()
  findByRole(@Query("role") role?: string) {
    return this.svc.findByRole(role);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.svc.findOne(id);
  }

  @Post()
  create(@Body() body: Record<string, any>) {
    return this.svc.create(body);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: Record<string, any>) {
    return this.svc.update(id, body);
  }

  @Post("avatar")
  @UseInterceptors(FileInterceptor("file", { storage: avatarStorage }))
  async uploadAvatar(@UploadedFile() file: Express.Multer.File) {
    const url = `/uploads/avatars/${file.filename}`;
    return { url };
  }
}
