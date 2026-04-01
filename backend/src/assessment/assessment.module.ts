import { Module, Global } from '@nestjs/common';
import { AssessmentController } from './assessment.controller';
import { AssessmentGeneratorService } from './assessment-generator.service';
import { AssessmentService } from './assessment.service';
import { ThreeLayerSearchService } from '../ai/three-layer-search.service';
import { AiService } from '../ai/ai.service';
import { GeminiService } from '../ai/gemini.service';
import { RagRetrievalService } from '../ai/rag-retrieval.service';
import { AiAccelerationService } from '../ai/acceleration.service';
import { ModuleContextService } from './module-context.service';
import { SyllabusExtractionService } from './syllabus-extraction.service';
import { AiMemoryService } from './ai-memory.service';
import { N8nModule } from '../n8n/n8n.module';
import { DatabaseModule } from '../database/database.module';

/**
 * Assessment Module
 * Handles quiz generation, three-layer search, AI-powered assessment creation,
 * and intelligent syllabus extraction with AI memory storage
 */
@Global()
@Module({
  imports: [N8nModule, DatabaseModule],
  providers: [
    AssessmentGeneratorService,
    AssessmentService, // Phase 4 Service
    ThreeLayerSearchService,
    AiService,
    GeminiService,
    RagRetrievalService,
    AiAccelerationService,
    ModuleContextService,
    SyllabusExtractionService,
    AiMemoryService,
  ],
  controllers: [AssessmentController],
  exports: [
    ThreeLayerSearchService,
    AssessmentGeneratorService,
    AssessmentService, // Export Phase 4 Service
  ],
})
export class AssessmentModule {}
