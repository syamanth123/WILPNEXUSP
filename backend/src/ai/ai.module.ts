
import { Module } from "@nestjs/common";
import { AiController } from "./ai.controller";
import { AiTutorController } from "./ai-tutor.controller";
import { AiService } from "./ai.service";
import { GeminiService } from "./gemini.service";
import { DatabaseModule } from "../database/database.module";
import { N8nModule } from "../n8n/n8n.module";
import { RagRetrievalService } from "./rag-retrieval.service";
import { TutorPromptBuilderService } from "./tutor-prompt-builder.service";

@Module({
  imports: [DatabaseModule, N8nModule],
  controllers: [AiController, AiTutorController],
  providers: [AiService, GeminiService, RagRetrievalService, TutorPromptBuilderService],
  exports: [AiService, GeminiService, RagRetrievalService, TutorPromptBuilderService],
})
export class AiModule {}

