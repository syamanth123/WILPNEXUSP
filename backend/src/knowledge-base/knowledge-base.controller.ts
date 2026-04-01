import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  UploadedFile,
  UseInterceptors,
  Body,
  Logger,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { extname, join } from "path";
import { randomUUID } from "crypto";
import { KnowledgeBaseService } from "./knowledge-base.service";
import { AiService } from "../ai/ai.service";
import { RagRetrievalService } from "../ai/rag-retrieval.service";
import { HandoutExtractionService } from "./handout-extraction.service";
import { IngestionService } from "./ingestion.service";

import { CreateKbDto } from "./dto/create-kb.dto";

const kbStorage = diskStorage({
  destination: join(process.cwd(), "uploads", "knowledge-base"),
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname);
    cb(null, `${randomUUID()}${ext}`);
  },
});

@Controller("knowledge-base")
export class KnowledgeBaseController {
  private readonly logger = new Logger(KnowledgeBaseController.name);
  private isHandoutItem(item: any): boolean {
    return (
      item?.content_section === 'HANDOUT'
      || item?.resource_type === 'HANDOUT'
      || String(item?.file_type || '').toLowerCase() === 'handout'
    );
  }

  constructor(
    private readonly svc: KnowledgeBaseService,
    private readonly ai: AiService,
    private readonly ragRetrievalService: RagRetrievalService,
    private readonly handoutExtraction: HandoutExtractionService,
    private readonly ingestion: IngestionService,
  ) {}

  @Get()
  findAll(
    @Query("workspace") workspace?: string,
    @Query("section") section?: "HANDOUT" | "RESOURCE",
  ) {
    const normalized = section ? (String(section).toUpperCase() as "HANDOUT" | "RESOURCE") : undefined;
    return this.svc.findAll(workspace, normalized).catch((error: any) => {
      this.logger.warn(`findAll failed, returning empty list: ${error?.message || error}`);
      return [];
    });
  }

  @Get("sections/:section")
  findBySection(
    @Param("section") section: "HANDOUT" | "RESOURCE",
    @Query("workspace") workspace?: string,
  ) {
    const normalized = String(section).toUpperCase() as "HANDOUT" | "RESOURCE";
    return this.svc.findBySection(normalized, workspace);
  }

  @Get("section-summary")
  getSectionSummary(@Query("workspace") workspace?: string) {
    return this.svc.getSectionProcessingSummary(workspace);
  }

  @Get("with-content")
  findAllWithContent(@Query("workspace") workspace?: string) {
    return this.svc.findAllWithContent(workspace).catch((error: any) => {
      this.logger.warn(`findAllWithContent failed, returning empty list: ${error?.message || error}`);
      return [];
    });
  }

  @Post("retrieve")
  async retrieveChunks(
    @Body()
    body: {
      query?: string;
      workspace?: string;
      subjectId?: number | string;
      chapterId?: string;
      subtopicId?: string;
      selectedFileIds?: string[];
      topK?: number;
    },
  ) {
    const query = String(body?.query || '').trim();
    if (!query) {
      throw new HttpException('query is required', HttpStatus.BAD_REQUEST);
    }

    const parsedSubjectId = Number(body?.subjectId);
    const subjectId = Number.isInteger(parsedSubjectId) && parsedSubjectId > 0
      ? parsedSubjectId
      : undefined;

    const selectedFileIds = Array.isArray(body?.selectedFileIds)
      ? Array.from(new Set(body.selectedFileIds.map((id) => String(id || '').trim()).filter(Boolean)))
      : undefined;

    const parsedTopK = Number(body?.topK);
    const topK = Number.isFinite(parsedTopK)
      ? Math.max(1, Math.min(Math.floor(parsedTopK), 20))
      : 8;

    const chunks = await this.ragRetrievalService.retrieveChunks({
      query,
      workspace: String(body?.workspace || '').trim() || undefined,
      subjectId,
      chapterId: body?.chapterId,
      subtopicId: body?.subtopicId,
      selectedFileIds,
      topK,
    });

    return {
      query,
      topK,
      count: chunks.length,
      chunks,
    };
  }

  /** Get extracted syllabus modules/topics for assessment topic selection */
  @Get("syllabus-modules")
  findSyllabusModules(@Query("workspace") workspace?: string) {
    return this.svc.findSyllabusModules(workspace);
  }

  /** Get the latest extracted handout for a workspace (for student topic selection) */
  @Get("handout/latest/:workspace")
  async getLatestHandoutByWorkspace(@Param("workspace") workspace: string) {
    try {
      const item = await this.svc.findLatestHandoutByWorkspace(workspace);
      if (!item) {
        throw new HttpException(
          `No handout found for workspace: ${workspace}`,
          HttpStatus.NOT_FOUND
        );
      }

      if (!item.parsed_content) {
        throw new HttpException(
          "Handout has not been parsed yet. Please wait for parsing to complete.",
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        success: true,
        itemId: item.id,
        item_title: item.title,
        file_type: item.file_type,
        workspace: item.workspace,
        parse_status: item.parse_status,
      };
    } catch (error: any) {
      this.logger.error(`Get latest handout error: ${error.message}`);
      throw error;
    }
  }

  /** Extract full handout information (modules, weightage, textbooks, references) */
  @Get("handout/:id/extract-full")
  async extractFullHandoutInfo(
    @Param("id") itemId: string,
    @Query("workspace") workspace?: string,
  ) {
    try {
      const item = await this.svc.findOne(itemId);
      if (!item) {
        throw new HttpException("KB item not found", HttpStatus.NOT_FOUND);
      }

      if (!this.isHandoutItem(item)) {
        throw new HttpException(
          "Only handout files can be fully extracted",
          HttpStatus.BAD_REQUEST
        );
      }

      if (!item.parsed_content) {
        throw new HttpException(
          "Handout has not been parsed yet. Please wait for parsing to complete.",
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Extracting full handout information for: ${item.title}`);

      // Call handout extraction service
      try {
        const extractedData = await this.handoutExtraction.extractHandoutInformation(
          item.parsed_content,
          item.title,
          workspace || item.workspace || "mathematics"
        );

        // Store extracted data in database (optional, for caching)
        // You could extend the KB schema to store this data

        return {
          success: true,
          itemId,
          item_title: item.title,
          extracted_data: extractedData,
          timestamp: new Date().toISOString(),
        };
      } catch (extractErr: any) {
        this.logger.error(`Extraction service error: ${extractErr?.message || extractErr}`);
        throw new HttpException(
          `Failed to extract handout: ${extractErr?.message || 'Unknown error'}`,
          HttpStatus.INTERNAL_SERVER_ERROR
        );
      }
    } catch (error: any) {
      this.logger.error(`Handout extraction error: ${error.message}`);
      throw error;
    }
  }

  /** Webhook for N8N Ingestion Completion */
  @Post("webhook")
  async handleWebhook(@Body() payload: any) {
    this.logger.log(`Received webhook for file ${payload.fileId} - Status: ${payload.status}`);
    return this.svc.handleN8nWebhook(payload);
  }

  /** Get all Topics from a handout */
  @Get("handout/:id/topics")
  async getHandoutTopics(
    @Param("id") itemId: string,
    @Query("level") level?: "foundational" | "intermediate" | "advanced",
  ) {
    try {
      const item = await this.svc.findOne(itemId);
      if (!item) {
        throw new HttpException("KB item not found", HttpStatus.NOT_FOUND);
      }

      if (!this.isHandoutItem(item)) {
        throw new HttpException(
          "Only handout files have topics",
          HttpStatus.BAD_REQUEST
        );
      }

      if (!item.parsed_content) {
        throw new HttpException(
          "Handout has not been parsed yet",
          HttpStatus.BAD_REQUEST
        );
      }

      // Extract the full handout data first
      const handoutData = await this.handoutExtraction.extractHandoutInformation(
        item.parsed_content,
        item.title,
        item.workspace || "mathematics"
      );

      let topics;
      if (level) {
        const levelData = this.handoutExtraction.getTopicsByLevel(handoutData, level);
        topics = levelData.topics;
      } else {
        topics = this.handoutExtraction.getAllTopics(handoutData);
      }

      return {
        success: true,
        itemId,
        item_title: item.title,
        level: level || "all",
        topics,
        module_count: handoutData.modules.length,
        total_topics: topics.length,
      };
    } catch (error: any) {
      this.logger.error(`Get handout topics error: ${error.message}`);
      throw error;
    }
  }

  /** Get weightage and assessment info for a handout */
  @Get("handout/:id/assessment-info")
  async getHandoutAssessmentInfo(@Param("id") itemId: string) {
    try {
      const item = await this.svc.findOne(itemId);
      if (!item) {
        throw new HttpException("KB item not found", HttpStatus.NOT_FOUND);
      }

      if (!this.isHandoutItem(item)) {
        throw new HttpException(
          "Only handout files support assessment extraction info",
          HttpStatus.BAD_REQUEST
        );
      }

      if (!item.parsed_content) {
        throw new HttpException(
          "Handout has not been parsed yet",
          HttpStatus.BAD_REQUEST
        );
      }

      const handoutData = await this.handoutExtraction.extractHandoutInformation(
        item.parsed_content,
        item.title,
        item.workspace || "mathematics"
      );

      return {
        success: true,
        itemId,
        item_title: item.title,
        weightage: handoutData.weightage,
        assessment_methods: handoutData.assessment_methods,
        evaluation_criteria: handoutData.evaluation_criteria,
        weightage_summary: this.handoutExtraction.getWeightageSummary(handoutData),
      };
    } catch (error: any) {
      this.logger.error(`Get assessment info error: ${error.message}`);
      throw error;
    }
  }

  /** Get resources (textbooks, references) from a handout */
  @Get("handout/:id/resources")
  async getHandoutResources(@Param("id") itemId: string) {
    try {
      const item = await this.svc.findOne(itemId);
      if (!item) {
        throw new HttpException("KB item not found", HttpStatus.NOT_FOUND);
      }

      if (!this.isHandoutItem(item)) {
        throw new HttpException(
          "Only handout files support extracted handout resources",
          HttpStatus.BAD_REQUEST
        );
      }

      if (!item.parsed_content) {
        throw new HttpException(
          "Handout has not been parsed yet",
          HttpStatus.BAD_REQUEST
        );
      }

      const handoutData = await this.handoutExtraction.extractHandoutInformation(
        item.parsed_content,
        item.title,
        item.workspace || "mathematics"
      );

      const resources = this.handoutExtraction.getResourcesSummary(handoutData);

      return {
        success: true,
        itemId,
        item_title: item.title,
        textbooks: handoutData.textbooks,
        reference_books: handoutData.reference_books,
        online_resources: handoutData.online_resources,
        summary: resources,
      };
    } catch (error: any) {
      this.logger.error(`Get resources error: ${error.message}`);
      throw error;
    }
  }

  @Post("upload")
  @UseInterceptors(FileInterceptor("file", { storage: kbStorage, limits: { fileSize: 50 * 1024 * 1024 } }))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: CreateKbDto,
  ) {
    if (!file) throw new HttpException("No file uploaded", HttpStatus.BAD_REQUEST);
    if (!body?.title || !String(body.title).trim()) {
      throw new HttpException('title is required', HttpStatus.BAD_REQUEST);
    }

    if (!body?.workspace || !String(body.workspace).trim()) {
      throw new HttpException('workspace is required', HttpStatus.BAD_REQUEST);
    }

    const allowedExtensions = new Set([
      '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.md', '.rtf',
      '.csv', '.tsv', '.json', '.xml', '.yaml', '.yml', '.html', '.htm', '.log', '.ini',
      '.mp4', '.mov', '.avi', '.mkv', '.webm', '.srt', '.vtt',
    ]);
    const fileExt = extname(file.originalname || '').toLowerCase();
    if (!allowedExtensions.has(fileExt)) {
      throw new HttpException(
        `Unsupported file type: ${fileExt || 'unknown'}`,
        HttpStatus.BAD_REQUEST,
      );
    }
    
    this.logger.log(`Processing upload: ${file.originalname} (${body.workspace})`);
    
    const normalizeArray = (value: unknown): string[] => {
      if (!value) return [];
      if (Array.isArray(value)) return value.map((v) => String(v)).filter(Boolean);
      if (typeof value !== "string") return [];

      const str = value.trim();
      if (!str) return [];

      if (str.startsWith("[") && str.endsWith("]")) {
        try {
          const parsed = JSON.parse(str);
          if (Array.isArray(parsed)) {
            return parsed.map((v) => String(v)).filter(Boolean);
          }
        } catch {
          // Fall through to comma-separated parsing.
        }
      }

      return str.split(",").map((v) => v.trim()).filter(Boolean);
    };

    const result = await this.ingestion.processFile(file, body.workspace || "mathematics", body.uploaded_by || "unknown", {
      title: body.title,
      contentSection: body.content_section,
      resourceType: body.resource_type,
      chapterId: body.chapter_id,
      topicId: body.topic_id,
      subtopicId: body.subtopic_id,
      linkedModuleIds: normalizeArray(body.linked_module_ids),
      linkedTopicIds: normalizeArray(body.linked_topic_ids),
    });
    
    // Clear AI cache
    // this.ai['kbCache'].clear();
    
    return result;
  }

  @Post(':id/retry-ingestion')
  async retryIngestion(
    @Param('id') id: string,
    @Query('force') force?: string,
  ) {
    try {
      const forceRetrigger = String(force || '').toLowerCase() === 'true';
      const result = await this.ingestion.retryIngestion(id, forceRetrigger);
      return result;
    } catch (error: any) {
      throw new HttpException(
        error?.message || 'Retry ingestion failed',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get(':id/ingestion-status')
  async getIngestionStatus(@Param('id') id: string) {
    const status = await this.svc.getIngestionStatus(id);
    if (!status) {
      throw new HttpException('KB item not found', HttpStatus.NOT_FOUND);
    }
    return status;
  }



  /** Background AI parsing of uploaded file */
  private async parseFileInBackground(itemId: string, filePath: string, fileName: string, fileType: string) {
    try {
      await this.svc.updateParseStatus(itemId, 'parsing');
      this.logger.log(`AI parsing started for ${fileName}...`);

      const result = await this.ai.parseFileContent(filePath, fileName, fileType);

      await this.svc.updateParsedContent(itemId, {
        parsedContent: result.parsedContent,
        chapters: result.chapters,
        summary: result.summary,
        parseStatus: 'completed',
      });

      // For handout files, also extract structured syllabus modules
      if (fileType === 'handout' && result.parsedContent) {
        try {
          const modules = await this.ai.extractSyllabusModules(result.parsedContent, result.chapters, fileName);
          if (modules) {
            // ✅ NEW: Store chapters structure with IDs for validation
            if (modules.chapters && Array.isArray(modules.chapters)) {
              await this.svc.updateChaptersStructure(itemId, modules.chapters);
              this.logger.log(`Chapters structure stored for ${fileName} — ${modules.chapters.length} chapters with subtopic IDs`);
            }
            
            // Store full extraction data for backward compatibility
            await this.svc.updateSyllabusModules(itemId, modules);
            const chapterCount = modules.chapters?.length || modules.modules?.length || 0;
            this.logger.log(`Syllabus modules extracted for ${fileName} — ${chapterCount} chapters/modules`);
          }
        } catch (modErr: any) {
          this.logger.warn(`Syllabus module extraction failed for ${fileName}: ${modErr?.message}`);
        }
      }

      // 🎥 For video files, also extract modules/topics from transcript
      if (fileType === 'video') {
        try {
          // Get the transcript that was already saved
          const item = await this.svc.findOne(itemId);
          if (item?.transcript) {
            this.logger.log(`🎥 Extracting syllabus from video transcript: ${fileName}`);
            const modules = await this.ai.extractSyllabusModules(
              item.transcript,
              result.chapters,
              fileName
            );
            if (modules) {
              // ✅ NEW: Store chapters structure from video extraction
              if (modules.chapters && Array.isArray(modules.chapters)) {
                await this.svc.updateChaptersStructure(itemId, modules.chapters);
                this.logger.log(`🎥 Chapters structure stored for ${fileName} — ${modules.chapters.length} chapters from video`);
              }
              
              await this.svc.updateSyllabusModules(itemId, modules);
              const chapterCount = modules.chapters?.length || modules.modules?.length || 0;
              this.logger.log(`🎥 Video syllabus extracted for ${fileName} — ${chapterCount} chapters/modules from transcript`);
            }
          }
        } catch (vidErr: any) {
          this.logger.warn(`🎥 Video module extraction failed for ${fileName}: ${vidErr?.message}`);
        }
      }

      this.logger.log(`AI parsing completed for ${fileName} — ${result.parsedContent.length} chars, ${result.chapters ? 'chapters extracted' : 'no chapters'}`);
    } catch (err: any) {
      this.logger.error(`AI parsing failed for ${fileName}: ${err?.message}`);
      try {
        await this.svc.updateParseStatus(itemId, 'failed');
      } catch { /* ignore */ }
    }
  }

  /** Re-parse an existing KB item */
  @Post(":id/reparse")
  async reparse(@Param("id") id: string) {
    const item = await this.svc.findOne(id);
    if (!item) return { error: "Item not found" };

    const absPath = join(process.cwd(), item.file_url);
    this.parseFileInBackground(item.id, absPath, item.file_name, item.file_type);
    return { status: "parsing", message: "AI is re-parsing this file in the background" };
  }

  /** Batch: Re-parse ALL pending/failed items in a workspace */
  @Post("batch/reparse-all")
  async batchReparseAll(@Query("workspace") workspace?: string) {
    this.logger.log(`Starting batch re-parse for workspace: ${workspace || 'all'}`);
    
    let sql = `SELECT id, file_url, file_name, file_type FROM knowledge_base WHERE parse_status IN ('pending', 'failed')`;
    const params: any[] = [];
    if (workspace) {
      sql += ` AND workspace = $1`;
      params.push(workspace);
    }
    
    const { rows } = await this.svc['pool'].query(sql, params);
    
    const jobs: Promise<any>[] = [];
    for (const item of rows) {
      const absPath = join(process.cwd(), item.file_url);
      jobs.push(
        this.parseFileInBackground(item.id, absPath, item.file_name, item.file_type)
          .catch(e => this.logger.warn(`Batch parse error for ${item.file_name}: ${e?.message}`))
      );
    }
    
    // Don't wait, let it run in background
    Promise.allSettled(jobs).then(() => {
      this.logger.log(`Batch re-parse completed for ${rows.length} items`);
    }).catch(() => {});

    return { 
      status: "batch_parsing_started", 
      count: rows.length,
      workspace: workspace || 'all',
      message: `Started re-parsing ${rows.length} pending/failed items. Check logs for progress.`
    };
  }

  /** Get parsing status of all items in a workspace */
  @Get("status/parse-progress")
  async getParseProgress(@Query("workspace") workspace?: string) {
    let sql = `SELECT parse_status, count(*) AS count FROM knowledge_base`;
    const params: any[] = [];
    if (workspace) {
      sql += ` WHERE workspace = $1`;
      params.push(workspace);
    }
    sql += ` GROUP BY parse_status`;
    
    const { rows } = await this.svc['pool'].query(sql, params);
    const stats: Record<string, number> = {};
    for (const row of rows) {
      stats[row.parse_status] = row.count;
    }
    
    return {
      workspace: workspace || 'all',
      stats,
      total: Object.values(stats).reduce((a, b) => a + b, 0),
      ready: (stats['completed'] || 0) + (stats['cached'] || 0),
    };
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.svc.remove(id);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.svc.findOne(id);
  }

  @Get(":id/transcript")
  async getTranscript(@Param("id") id: string) {
    const item = await this.svc.findOne(id);
    return { transcript: item?.transcript || null };
  }

  @Patch(":id/transcript")
  async updateTranscript(
    @Param("id") id: string,
    @Body() body: { transcript: string },
  ) {
    return this.svc.updateTranscript(id, body.transcript);
  }

  /** ══════════════════════════════════════════════════════════════════
      EXTRACTION & APPROVAL WORKFLOW ENDPOINTS (Faculty Actions)
      ══════════════════════════════════════════════════════════════════ */

  /**
   * Mark a KB file as the primary syllabus/handout for a workspace
   * Only one file can be primary per workspace
   * PATCH /knowledge-base/:id/mark-primary
   */
  @Patch(":id/mark-primary")
  async markAsPrimaryHandout(
    @Param("id") id: string,
    @Body() body: { workspace?: string }
  ) {
    try {
      const item = await this.svc.findOne(id);
      if (!item) {
        throw new HttpException("KB item not found", HttpStatus.NOT_FOUND);
      }

      const workspace = body.workspace || item.workspace;
      const result = await this.svc.markAsPrimaryHandout(id, workspace);

      return {
        success: true,
        message: `File marked as primary handout for workspace: ${workspace}`,
        item: {
          id: result.id,
          title: result.title,
          isPrimaryHandout: result.is_primary_handout,
          workspace: result.workspace,
        },
      };
    } catch (error: any) {
      this.logger.error(`Mark primary handout error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Unmark a KB file as primary (revert to supporting file)
   * PATCH /knowledge-base/:id/unmark-primary
   */
  @Patch(":id/unmark-primary")
  async unmarkPrimaryHandout(@Param("id") id: string) {
    try {
      const result = await this.svc.unmarkPrimaryHandout(id);
      return {
        success: true,
        message: "File unmarked as primary handout",
        item: {
          id: result.id,
          title: result.title,
          isPrimaryHandout: result.is_primary_handout,
        },
      };
    } catch (error: any) {
      this.logger.error(`Unmark primary handout error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get the current primary handout for a workspace
   * GET /knowledge-base/primary/:workspace
   */
  @Get("primary/:workspace")
  async getPrimaryHandout(@Param("workspace") workspace: string) {
    try {
      const item = await this.svc.getPrimaryHandout(workspace);
      return {
        success: true,
        item: item || null,
        message: item ? "Primary handout found" : "No primary handout assigned for this workspace",
      };
    } catch (error: any) {
      this.logger.error(`Get primary handout error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Set extraction approval status by faculty
   * Faculty reviews AI-extracted syllabus and approves/rejects it
   * PATCH /knowledge-base/:id/set-extraction-status
   * body: { status: 'approved'|'needs_review'|'rejected'|'pending', notes?: string }
   */
  @Patch(":id/set-extraction-status")
  async setExtractionStatus(
    @Param("id") id: string,
    @Body() body: { status: string; notes?: string; approvedBy?: string }
  ) {
    try {
      const validStatuses = ["pending", "approved", "needs_review", "rejected"];
      if (!validStatuses.includes(body.status)) {
        throw new HttpException(
          `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
          HttpStatus.BAD_REQUEST
        );
      }

      const result = await this.svc.setExtractionStatus(
        id,
        body.status as any,
        body.approvedBy,
        body.notes
      );

      this.logger.log(`Extraction status set to '${body.status}' for KB item ${id}`);

      return {
        success: true,
        message: `Extraction status updated to: ${body.status}`,
        item: {
          id: result.id,
          title: result.title,
          extractionStatus: result.extraction_status,
          extractionApprovedBy: result.extraction_approved_by,
          extractionApprovedAt: result.extraction_approved_at,
        },
      };
    } catch (error: any) {
      this.logger.error(`Set extraction status error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get full extraction details for a KB item
   * Includes chapters structure, approval info, extraction history
   * GET /knowledge-base/:id/extraction-details
   */
  @Get(":id/extraction-details")
  async getExtractionDetails(@Param("id") id: string) {
    try {
      const item = await this.svc.getExtractionDetails(id);
      if (!item) {
        throw new HttpException("KB item not found", HttpStatus.NOT_FOUND);
      }

      // Parse chapters structure for cleaner display
      const chaptersData = this.svc.parseChaptersStructure(item.chapters_structure);

      return {
        success: true,
        item: {
          id: item.id,
          title: item.title,
          fileName: item.file_name,
          fileType: item.file_type,
          workspace: item.workspace,
          isPrimaryHandout: item.is_primary_handout,
          extractionStatus: item.extraction_status,
          extractionApprovedBy: item.extraction_approved_by,
          extractionApprovedAt: item.extraction_approved_at,
          extractionRequestedAt: item.extraction_requested_at,
          extractionNotes: item.extraction_notes,
          chapters: chaptersData,
          summary: item.summary,
          uploadedBy: item.uploaded_by,
          createdAt: item.created_at,
        },
      };
    } catch (error: any) {
      this.logger.error(`Get extraction details error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get approved syllabus for a workspace
   * Returns all approved extractions (can be primary + supporting files)
   * GET /knowledge-base/approved-syllabus/:workspace
   */
  @Get("approved-syllabus/:workspace")
  async getApprovedSyllabus(@Param("workspace") workspace: string) {
    try {
      const items = await this.svc.getApprovedSyllabus(workspace);

      return {
        success: true,
        workspace,
        count: items.length,
        approved: items.map((item: any) => ({
          id: item.id,
          title: item.title,
          fileName: item.file_name,
          fileType: item.file_type,
          isPrimaryHandout: item.is_primary_handout,
          chapters: this.svc.parseChaptersStructure(item.chapters_structure),
          summary: item.summary,
          approvedAt: item.extraction_approved_at,
        })),
      };
    } catch (error: any) {
      this.logger.error(`Get approved syllabus error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get approved PRIMARY syllabus for a workspace
   * Returns only the primary handout if approved
   * GET /knowledge-base/approved-primary/:workspace
   */
  @Get("approved-primary/:workspace")
  async getApprovedPrimarySyllabus(@Param("workspace") workspace: string) {
    try {
      const item = await this.svc.getApprovedPrimarySyllabus(workspace);

      if (!item) {
        return {
          success: true,
          workspace,
          approved: null,
          message: "No approved primary handout for this workspace",
        };
      }

      return {
        success: true,
        workspace,
        approved: {
          id: item.id,
          title: item.title,
          fileType: item.file_type,
          chapters: this.svc.parseChaptersStructure(item.chapters_structure),
          summary: item.summary,
        },
      };
    } catch (error: any) {
      this.logger.error(`Get approved primary syllabus error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get pending extractions awaiting faculty review
   * Used by faculty dashboard to find items that need approval
   * GET /knowledge-base/pending/:workspace
   */
  @Get("pending/:workspace")
  async getPendingExtractions(@Param("workspace") workspace?: string) {
    try {
      const items = await this.svc.getPendingExtractions(workspace);

      return {
        success: true,
        workspace: workspace || "all",
        count: items.length,
        pending: items.map((item: any) => ({
          id: item.id,
          title: item.title,
          fileName: item.file_name,
          fileType: item.file_type,
          extractionStatus: item.extraction_status,
          extractionRequestedAt: item.extraction_requested_at,
          uploadedBy: item.uploaded_by,
        })),
      };
    } catch (error: any) {
      this.logger.error(`Get pending extractions error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Validate chapter/subtopic selection before quiz generation
   * Student provides: fileId, chapterId, subtopicId, workspaceId
   * Checks if they exist in the approved syllabus
   * POST /knowledge-base/validate-selection
   */
  @Post("validate-selection")
  async validateSelection(
    @Body()
    body: {
      fileId: string;
      chapterId: string;
      subtopicId?: string;
      workspaceId: string;
    }
  ) {
    try {
      // Get the KB item
      const item = await this.svc.findOne(body.fileId);
      if (!item) {
        return {
          valid: false,
          error: "Selected file not found",
          details: { fileId: body.fileId },
        };
      }

      // Check if extraction is approved
      if (item.extraction_status !== "approved") {
        return {
          valid: false,
          error: `File extraction not approved yet (status: ${item.extraction_status})`,
          details: { extractionStatus: item.extraction_status },
        };
      }

      // Validate chapter/subtopic exist
      const validation = this.svc.validateChapterSubtopic(
        item.chapters_structure,
        body.chapterId,
        body.subtopicId
      );

      if (!validation.valid) {
        return {
          valid: false,
          error: validation.error,
          details: {
            fileId: body.fileId,
            chapterId: body.chapterId,
            subtopicId: body.subtopicId,
          },
        };
      }

      return {
        valid: true,
        message: "Selection is valid for quiz generation",
        details: {
          fileId: body.fileId,
          fileName: item.file_name,
          chapterId: body.chapterId,
          subtopicId: body.subtopicId || null,
          extractionStatus: item.extraction_status,
        },
      };
    } catch (error: any) {
      this.logger.error(`Validate selection error: ${error.message}`);
      return {
        valid: false,
        error: `Validation error: ${error.message}`,
      };
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // N8N CALLBACK ENDPOINTS
  // ══════════════════════════════════════════════════════════════════

  @Patch(":id/parsed-content")
  async updateParsedContent(
    @Param("id") id: string,
    @Body() body: { parsedContent: string; chapters: string; summary: string; parseStatus: string }
  ) {
    this.logger.log(`Received parsed content update for ${id} from N8N`);
    return this.svc.updateParsedContent(id, body);
  }
  
  @Patch(":id/chunks")
  async updateChunks(
    @Param("id") id: string,
    @Body() body: { chunks: { content: string; index: number; metadata?: any }[] }
  ) {
    this.logger.log(`Received chunks update for ${id} from N8N (${body.chunks.length} chunks)`);
    // Ensure metadata is always present
    const normalizedChunks = body.chunks.map(chunk => ({
      content: chunk.content,
      index: chunk.index,
      metadata: chunk.metadata ?? {}
    }));
    return this.svc.saveChunks(id, normalizedChunks);
  }
}
