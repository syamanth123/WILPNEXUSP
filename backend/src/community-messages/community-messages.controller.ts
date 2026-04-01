import {
  Controller,
  Get,
  Post,
  Body,
  Param,
} from "@nestjs/common";
import { CommunityMessagesService } from "./community-messages.service";

@Controller("community-messages")
export class CommunityMessagesController {
  constructor(private readonly svc: CommunityMessagesService) {}

  @Get(":doubtId")
  findByDoubt(@Param("doubtId") doubtId: string) {
    return this.svc.findByDoubt(doubtId);
  }

  @Post(":doubtId")
  create(
    @Param("doubtId") doubtId: string,
    @Body()
    body: {
      sender_name: string;
      sender_avatar: string;
      sender_avatar_url?: string | null;
      sender_role: string;
      content: string;
      reply_to_id?: string | null;
    },
  ) {
    return this.svc.create(doubtId, body);
  }
}
