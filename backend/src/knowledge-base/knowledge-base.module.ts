import { Module } from "@nestjs/common";
import { KnowledgeBaseController } from "./knowledge-base.controller";
import { KnowledgeBaseService } from "./knowledge-base.service";
import { HandoutExtractionService } from "./handout-extraction.service";
import { IngestionService } from "./ingestion.service";
import { DatabaseModule } from "../database/database.module";
import { AiModule } from "../ai/ai.module";
import { N8nModule } from "../n8n/n8n.module";

@Module({
  imports: [DatabaseModule, AiModule, N8nModule],
  controllers: [KnowledgeBaseController],
  providers: [KnowledgeBaseService, HandoutExtractionService, IngestionService],
  exports: [HandoutExtractionService, IngestionService],
})
export class KnowledgeBaseModule {}
