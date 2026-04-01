import { Module } from "@nestjs/common";
import { CommunityMessagesController } from "./community-messages.controller";
import { CommunityMessagesService } from "./community-messages.service";
import { DatabaseModule } from "../database/database.module";

@Module({
  imports: [DatabaseModule],
  controllers: [CommunityMessagesController],
  providers: [CommunityMessagesService],
})
export class CommunityMessagesModule {}
