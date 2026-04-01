import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { extname, join } from "path";
import { randomUUID } from "crypto";
import { existsSync, mkdirSync } from "fs";
import { DiscussionsService } from "./discussions.service";

function ensureDir(dir: string) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

const DISCUSSIONS_UPLOAD_DIR = ensureDir(
  join(process.cwd(), "uploads", "discussions"),
);

const discussionStorage = diskStorage({
  destination: DISCUSSIONS_UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname);
    cb(null, `${randomUUID()}${ext}`);
  },
});

@Controller("discussions")
export class DiscussionsController {
  constructor(private readonly svc: DiscussionsService) {}

  @Get()
  findAll(@Query("workspace") workspace?: string) {
    return this.svc.findAll(workspace);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.svc.findOne(id);
  }

  @Post()
  create(
    @Body()
    body: {
      title: string;
      description: string;
      posted_by: string;
      workspace?: string;
      type?: string;
      topics?: string[];
      attachment?: string;
    },
  ) {
    return this.svc.create(body);
  }

  @Post("with-files")
  @UseInterceptors(
    FilesInterceptor("files", 10, { storage: discussionStorage }),
  )
  async createWithFiles(
    @UploadedFiles() files: Express.Multer.File[],
    @Body()
    body: {
      title: string;
      description: string;
      posted_by: string;
      workspace?: string;
      type?: string;
    },
  ) {
    const fileNames = (files || []).map((f) => f.originalname).join(", ");
    const fileUrls = (files || [])
      .map((f) => `/uploads/discussions/${f.filename}`)
      .join(", ");

    return this.svc.create({
      ...body,
      attachment: fileNames || undefined,
      file_urls: fileUrls || undefined,
    });
  }

  @Patch(":id/helpful")
  toggleHelpful(
    @Param("id") id: string,
    @Body() body: { helpful_count: number },
  ) {
    return this.svc.updateHelpful(id, body.helpful_count);
  }

  @Patch(":id/pin")
  togglePin(@Param("id") id: string) {
    return this.svc.togglePin(id);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.svc.remove(id);
  }

  // ─── Replies ───

  @Get(":id/replies")
  findReplies(@Param("id") id: string) {
    return this.svc.findReplies(id);
  }

  @Post(":id/replies")
  createReply(
    @Param("id") id: string,
    @Body()
    body: {
      posted_by: string;
      content: string;
      attachment?: string;
    },
  ) {
    return this.svc.createReply({
      discussion_id: id,
      posted_by: body.posted_by,
      content: body.content,
      attachment: body.attachment,
    });
  }

  @Post(":id/replies/with-files")
  @UseInterceptors(
    FilesInterceptor("files", 10, { storage: discussionStorage }),
  )
  async createReplyWithFiles(
    @Param("id") id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body()
    body: {
      posted_by: string;
      content: string;
    },
  ) {
    const fileNames = (files || []).map((f) => f.originalname).join(", ");
    const fileUrls = (files || [])
      .map((f) => `/uploads/discussions/${f.filename}`)
      .join(", ");

    return this.svc.createReply({
      discussion_id: id,
      posted_by: body.posted_by,
      content: body.content,
      attachment: fileNames || undefined,
      file_urls: fileUrls || undefined,
    });
  }

  @Patch("replies/:replyId/helpful")
  toggleReplyHelpful(
    @Param("replyId") replyId: string,
    @Body() body: { helpful_count: number },
  ) {
    return this.svc.updateReplyHelpful(replyId, body.helpful_count);
  }
}
