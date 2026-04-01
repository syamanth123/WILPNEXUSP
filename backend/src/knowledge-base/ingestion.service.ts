import { Injectable, Logger } from '@nestjs/common';
import { KnowledgeBaseService } from './knowledge-base.service';
import { AiService } from '../ai/ai.service';
import { RagRetrievalService } from '../ai/rag-retrieval.service';
import { N8nService } from '../n8n/n8n.service';
import { KbContentSection, KbResourceType } from './dto/create-kb.dto';
import * as fs from 'fs';
import * as path from 'path';
import pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';
import JSZip from 'jszip';

interface ExtractionResult {
  text: string;
  summary: string;
  chapters: string[];
  keywords: string[];
  subject: string;
  topics: string[];
}

interface ProcessFileOptions {
  title?: string;
  contentSection?: KbContentSection;
  resourceType?: KbResourceType;
  chapterId?: string;
  topicId?: string;
  subtopicId?: string;
  linkedModuleIds?: string[];
  linkedTopicIds?: string[];
}

interface ChunkDraft {
  content: string;
  index: number;
  charStart: number;
  charEnd: number;
  overlapWithPrevious: number;
}

type IngestionLifecycleStatus =
  | 'uploaded'
  | 'parsing'
  | 'parsed'
  | 'indexing'
  | 'indexed'
  | 'failed';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);
  private readonly minExtractedChars = 50;
  private readonly externalWorkflowTimeoutMs = Number(process.env.KB_WORKFLOW_TIMEOUT_MS || 15000);
  private readonly supportedExtensions = new Set([
    '.pdf', '.doc', '.docx', '.txt', '.md', '.rtf', '.csv', '.tsv', '.json', '.xml', '.yaml', '.yml',
    '.html', '.htm', '.log', '.ini', '.ppt', '.pptx', '.odp', '.key', '.srt', '.vtt', '.mp4', '.mov',
    '.avi', '.mkv', '.webm', '.m4v',
  ]);
  private readonly chunkConfig = {
    targetChars: 850,
    maxChars: 1050,
    minChars: 120,
    overlapChars: 120,
  };

  private readonly n8nFileBaseUrl = String(process.env.N8N_KB_FILE_BASE_URL || '').trim();
  private readonly backendPublicBaseUrl = String(
    process.env.BACKEND_PUBLIC_URL
    || process.env.PUBLIC_API_BASE_URL
    || process.env.APP_BASE_URL
    || '',
  ).trim();

  constructor(
    private readonly kbService: KnowledgeBaseService,
    private readonly aiService: AiService,
    private readonly ragRetrievalService: RagRetrievalService,
    private readonly n8nService: N8nService,
  ) {}

  private async transitionStatus(kbId: string, status: IngestionLifecycleStatus, reason?: string): Promise<void> {
    if (status === 'uploaded') {
      await this.kbService.updateParseStatus(kbId, 'uploaded');
      await this.kbService.updateProcessingStatus(kbId, 'pending');
      return;
    }

    if (status === 'parsing') {
      await this.kbService.updateParseStatus(kbId, 'parsing');
      await this.kbService.updateProcessingStatus(kbId, 'processing');
      return;
    }

    if (status === 'parsed') {
      await this.kbService.updateParseStatus(kbId, 'parsed');
      return;
    }

    if (status === 'indexing') {
      await this.kbService.updateProcessingStatus(kbId, 'processing');
      return;
    }

    if (status === 'indexed') {
      // Preserve existing AI read contracts that treat completed/cached as ready.
      await this.kbService.updateParseStatus(kbId, 'completed');
      await this.kbService.updateProcessingStatus(kbId, 'indexed');
      return;
    }

    await this.kbService.updateParseStatus(kbId, 'failed');
    await this.kbService.updateProcessingStatus(kbId, 'failed', reason || 'Ingestion failed');
  }

  private validateUploadedFileMetadata(file: Express.Multer.File, workspace: string): void {
    if (!file?.path || !file?.originalname) {
      throw new Error('Invalid file payload for ingestion');
    }

    const normalizedWorkspace = String(workspace || '').trim();
    if (!normalizedWorkspace) {
      throw new Error('Workspace is required for ingestion');
    }

    if (!Number.isFinite(Number(file.size)) || Number(file.size) <= 0) {
      throw new Error('Uploaded file size is invalid');
    }

    if (!fs.existsSync(file.path)) {
      throw new Error('Uploaded file not found on disk');
    }

    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ext || !this.supportedExtensions.has(ext)) {
      throw new Error(`Unsupported file extension: ${ext || 'unknown'}`);
    }
  }

  private async triggerN8nSafely(params: {
    fileId: string;
    fileUrl: string;
    fileName: string;
    fileType: string;
    workspace: string;
  }): Promise<{ accepted: boolean; queued: boolean; message: string }> {
    const timeoutMs = Number.isFinite(this.externalWorkflowTimeoutMs)
      ? Math.max(1000, this.externalWorkflowTimeoutMs)
      : 15000;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`N8N trigger timed out after ${timeoutMs}ms`)), timeoutMs);
      });

      const result = await Promise.race([
        this.n8nService.triggerKbIngestion(params),
        timeoutPromise,
      ]);

      return {
        accepted: Boolean((result as any)?.accepted),
        queued: Boolean((result as any)?.queued),
        message: String((result as any)?.message || ''),
      };
    } catch (error: any) {
      const message = String(error?.message || 'N8N trigger failed');
      this.logger.warn(`N8N trigger failed for ${params.fileId}: ${message}`);
      return {
        accepted: false,
        queued: false,
        message,
      };
    }
  }

  /**
   * Main entry point for file ingestion
   */
  async processFile(
    file: Express.Multer.File,
    workspace: string,
    uploadedBy: string,
    options: ProcessFileOptions = {}
  ) {
    this.validateUploadedFileMetadata(file, workspace);

    const fileExt = path.extname(file.originalname).toLowerCase().replace('.', '');
    const fileName = options.title || file.originalname;

    const inferredResourceType = this.inferResourceType(file.originalname, file.mimetype);
    const resourceType = options.resourceType || inferredResourceType;
    const contentSection =
      options.contentSection || (resourceType === 'HANDOUT' ? 'HANDOUT' : 'RESOURCE');
    const legacyFileType = this.toLegacyFileType(fileExt, resourceType, contentSection);

    // 1. Create initial DB record
    const kbItem = await this.kbService.create({
      title: fileName,
      file_type: legacyFileType,
      file_url: file.path, // Assuming local storage for now
      file_name: fileName,
      file_size: file.size,
      workspace: workspace,
      uploaded_by: uploadedBy,
      content_section: contentSection,
      resource_type: resourceType,
      chapter_id: options.chapterId,
      topic_id: options.topicId,
      subtopic_id: options.subtopicId,
      linked_module_ids: options.linkedModuleIds || [],
      linked_topic_ids: options.linkedTopicIds || [],
    });

    await this.transitionStatus(kbItem.id, 'uploaded');

    this.logger.log(`Created KB Item ${kbItem.id}, starting processing...`);

    // 2. Start async processing (fire & forget for response, but await logic)
    this.handleProcessing(kbItem.id, file.path, legacyFileType, workspace, contentSection).catch(err => {
      this.logger.error(`Processing failed for ${kbItem.id}:`, err);
      this.transitionStatus(kbItem.id, 'failed', String(err?.message || 'Ingestion failed'));
    });

    return kbItem;
  }

  private toForwardSlashPath(input: string): string {
    return String(input || '').replace(/\\/g, '/');
  }

  private buildPublicFileUrl(filePath: string): string {
    const raw = String(filePath || '').trim();
    if (!raw) return raw;

    if (/^https?:\/\//i.test(raw)) {
      return raw;
    }

    const normalized = this.toForwardSlashPath(raw);
    const marker = '/uploads/';
    const markerIndex = normalized.toLowerCase().indexOf(marker);
    const relativeUploadsPath = markerIndex >= 0
      ? normalized.slice(markerIndex)
      : normalized.startsWith('uploads/')
        ? `/${normalized}`
        : '';

    const explicitBase = this.n8nFileBaseUrl || this.backendPublicBaseUrl;
    if (explicitBase && relativeUploadsPath) {
      return `${explicitBase.replace(/\/$/, '')}${relativeUploadsPath}`;
    }

    // If no public base is configured, fallback to local path for same-host n8n deployments.
    return raw;
  }

  /**
   * Async Processing Logic
   */
  private async handleProcessing(
    kbId: string,
    filePath: string,
    fileType: string,
    workspace: string,
    contentSection: KbContentSection,
    allowReindex = false,
  ) {
    try {
      const existing = await this.kbService.findOne(kbId);
      if (!existing) {
        throw new Error('Knowledge-base item not found for processing');
      }

      const currentProcessingStatus = String(existing.processing_status || '').toLowerCase();
      const currentParseStatus = String(existing.parse_status || '').toLowerCase();
      if (!allowReindex && currentProcessingStatus === 'indexed') {
        this.logger.log(`Skipping ingestion for ${kbId}: already indexed.`);
        return;
      }

      if (!allowReindex && currentProcessingStatus === 'processing' && (currentParseStatus === 'parsing' || currentParseStatus === 'processing')) {
        this.logger.log(`Skipping ingestion for ${kbId}: processing already in progress.`);
        return;
      }

      await this.transitionStatus(kbId, 'parsing');

      // 0. Check for N8N Workflow
      const fileUrlForN8n = this.buildPublicFileUrl(filePath);
      const n8nResult = await this.triggerN8nSafely({
        fileId: kbId,
        fileUrl: fileUrlForN8n,
        fileName: path.basename(filePath),
        fileType,
        workspace,
      });

      if (n8nResult.accepted) {
        this.logger.log(`Offloaded processing to N8N for ${kbId}; queued=${n8nResult.queued} message=${n8nResult.message}`);
        // Schedule a watchdog: if N8N doesn't call back within 2 minutes, re-process internally
        const watchdogMs = Number(process.env.N8N_CALLBACK_WATCHDOG_MS || 120000);
        setTimeout(async () => {
          try {
            const item = await this.kbService.findOne(kbId);
            if (!item) return;
            const ps = String(item.processing_status || '').toLowerCase();
            if (ps !== 'indexed' && ps !== 'failed') {
              this.logger.warn(`N8N callback watchdog triggered for ${kbId}; re-processing internally`);
              await this.handleProcessing(kbId, filePath, fileType, workspace, contentSection, true);
            }
          } catch (wdErr: any) {
            this.logger.error(`Watchdog re-processing failed for ${kbId}: ${wdErr?.message}`);
          }
        }, watchdogMs);
        return;
      }

      this.logger.warn(`N8N ingestion unavailable for ${kbId}; using internal fallback. reason=${n8nResult.message}`);

      // Step 1: Parse file content — use deterministic extraction first (reliable), then try AI enrichment
      let fallbackText = '';
      try {
        fallbackText = await this.extractText(filePath, fileType);
      } catch (extractErr: any) {
        this.logger.warn(`Text extraction failed for ${kbId}: ${extractErr?.message || extractErr}`);
      }

      let parsed: { parsedContent?: string; chapters?: string; summary?: string } = {};
      try {
        parsed = await this.aiService.parseFileContent(filePath, path.basename(filePath), fileType);
      } catch (parseErr: any) {
        this.logger.warn(`AI parse failed for ${kbId}; using deterministic text extraction fallback. ${parseErr?.message || parseErr}`);
      }

      const text = this.normalizeExtractedText(parsed.parsedContent || fallbackText, 120000);

      if (!text || text.length < this.minExtractedChars) {
        throw new Error('Extracted text is too short or empty');
      }

      // Step 2: AI metadata enrichment (keywords and fallback summary) — non-blocking
      let aiMetadata: ExtractionResult = { text: '', summary: '', chapters: [], keywords: [], subject: workspace, topics: [] };
      try {
        aiMetadata = await this.analyzeContent(text, workspace);
      } catch (enrichErr: any) {
        this.logger.warn(`AI metadata enrichment failed for ${kbId}; using defaults. ${enrichErr?.message || enrichErr}`);
      }
      const chaptersValue = String(parsed.chapters || '').trim() || JSON.stringify(aiMetadata.chapters || []);
      const summaryValue = parsed.summary || aiMetadata.summary;

      // Step 3: Update KB Item with Metadata
      await this.kbService.updateParsedContent(kbId, {
        parsedContent: text,
        summary: summaryValue,
        chapters: chaptersValue,
        keywords: aiMetadata.keywords,
        parseStatus: 'parsed',
      });

      await this.transitionStatus(kbId, 'parsed');
      await this.transitionStatus(kbId, 'indexing');

      // Step 4: Chunking & Embedding
      const chunks = this.chunkText(text);
      const chunkPayload = await this.buildChunkPayload(chunks, aiMetadata.chapters || [], aiMetadata.keywords || []);
      if (chunkPayload.length === 0) {
        throw new Error('No useful chunks generated for indexing');
      }
      await this.kbService.saveChunks(kbId, chunkPayload);

      // Handouts are syllabus authority files: trigger full chapter/topic extraction.
      if (contentSection === 'HANDOUT') {
        try {
          const modules = await this.aiService.extractSyllabusModules(
            text,
            chaptersValue,
            path.basename(filePath),
          );

          if (modules) {
            await this.kbService.updateSyllabusModules(kbId, modules);
            if (modules.chapters && Array.isArray(modules.chapters)) {
              await this.kbService.updateChaptersStructure(kbId, modules.chapters, 'needs_review');
            }
          }
        } catch (extractErr: any) {
          this.logger.warn(`Syllabus extraction failed for ${kbId}: ${extractErr?.message || extractErr}`);
        }
      }

      // Step 5: Mark Complete
      await this.transitionStatus(kbId, 'indexed');
      
      this.logger.log(`Processing complete for KB ${kbId}`);

    } catch (error: any) {
      const message = String(error?.message || 'Unknown ingestion error');
      this.logger.error(`Processing error for ${kbId}: ${message}`);
      await this.transitionStatus(kbId, 'failed', message);
      throw error;
    }
  }

  private inferResourceType(fileName: string, mimeType?: string): KbResourceType {
    const lowerName = fileName.toLowerCase();
    const lowerMime = String(mimeType || '').toLowerCase();
    const ext = path.extname(lowerName);

    if (/handout|syllabus|curriculum|course.?outline|course.?plan/.test(lowerName)) {
      return 'HANDOUT';
    }
    if (lowerMime.startsWith('video/') || ['.mp4', '.mov', '.avi', '.mkv', '.webm'].includes(ext)) {
      return 'VIDEO';
    }
    if (/video.?transcript|lecture.?transcript|caption|subtitle|closed.?caption/.test(lowerName)) {
      return 'VIDEO_TRANSCRIPT';
    }
    if (['.ppt', '.pptx', '.odp', '.key'].includes(ext)) {
      return 'PPT';
    }
    if (/transcript/.test(lowerName) || ['.srt', '.vtt'].includes(ext)) {
      return 'TRANSCRIPT';
    }
    if (/note|lecture.?note/.test(lowerName) || ['.md', '.txt', '.rtf'].includes(ext)) {
      return 'NOTES';
    }
    if (['.pdf', '.doc', '.docx'].includes(ext)) {
      return 'RESOURCE';
    }
    return 'OTHER';
  }

  private decodeXmlEntities(input: string): string {
    return String(input || '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  private normalizeExtractedText(input: string, maxChars = 30000): string {
    return String(input || '')
      .replace(/\u0000/g, ' ')
      .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxChars);
  }

  private async extractTextFromOfficeZip(filePath: string, fileName: string, maxChars = 30000): Promise<string> {
    try {
      const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
      const lower = String(fileName || '').toLowerCase();
      const candidates = Object.keys(zip.files)
        .filter((entryPath) => {
          const entry = entryPath.toLowerCase();
          if (lower.endsWith('.pptx')) {
            return /^ppt\/slides\/slide\d+\.xml$/.test(entry)
              || /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(entry)
              || entry === 'ppt/presentation.xml';
          }
          if (lower.endsWith('.docx')) {
            return entry === 'word/document.xml'
              || /^word\/header\d+\.xml$/.test(entry)
              || /^word\/footer\d+\.xml$/.test(entry)
              || entry === 'word/footnotes.xml'
              || entry === 'word/endnotes.xml';
          }
          return false;
        })
        .sort();

      const chunks: string[] = [];
      for (const entryPath of candidates) {
        const file = zip.file(entryPath);
        if (!file) continue;

        const xml = await file.async('text');
        const cleaned = this.decodeXmlEntities(xml)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleaned.length > 0) chunks.push(cleaned);
      }

      return this.normalizeExtractedText(chunks.join('\n\n'), maxChars);
    } catch {
      return '';
    }
  }

  private toLegacyFileType(
    extension: string,
    resourceType: KbResourceType,
    contentSection: KbContentSection,
  ): string {
    if (contentSection === 'HANDOUT' || resourceType === 'HANDOUT') return 'handout';
    if (resourceType === 'VIDEO') return 'video';
    if (resourceType === 'VIDEO_TRANSCRIPT') return 'transcript';
    if (resourceType === 'PPT') return 'ppt';
    if (resourceType === 'TRANSCRIPT') return 'transcript';
    if (resourceType === 'NOTES') return 'notes';
    if (!extension) return 'resource';
    return extension;
  }

  async retryIngestion(kbId: string, force = false) {
    const item = await this.kbService.findOne(kbId);
    if (!item) {
      throw new Error('Knowledge-base item not found');
    }

    const processingStatus = String(item.processing_status || '').toLowerCase();
    if (!force && processingStatus !== 'failed') {
      throw new Error('Retry is only allowed for failed ingestion items. Use force retrigger to re-index indexed files.');
    }

    if (!item.file_url || !fs.existsSync(item.file_url)) {
      throw new Error('Source file missing on disk; re-upload required');
    }

    await this.kbService.resetForRetry(kbId);

    const workspace = String(item.workspace || '').trim() || 'mathematics';
    const section: KbContentSection = String(item.content_section || '').toUpperCase() === 'HANDOUT'
      ? 'HANDOUT'
      : 'RESOURCE';

    this.handleProcessing(kbId, item.file_url, item.file_type, workspace, section, force).catch((err) => {
      this.logger.error(`Retry processing failed for ${kbId}:`, err);
      this.transitionStatus(kbId, 'failed', err.message || 'Retry ingestion failed');
    });

    return {
      success: true,
      fileId: kbId,
      status: 'processing',
      message: force ? 'Re-indexing started' : 'Retry ingestion started',
      force,
    };
  }

  /**
   * Text Extraction Strategy
   */
  private async extractText(filePath: string, fileType: string): Promise<string> {
    if (!fs.existsSync(filePath)) {
      throw new Error('Source file is missing on disk');
    }

    const buffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath).toLowerCase();
    const normalizedType = String(fileType || '').toLowerCase();
    
    // For legacy/semantic types (handout, resource, notes, etc.), resolve the
    // actual format from the file extension on disk so we parse correctly.
    const actualExt = path.extname(filePath).toLowerCase().replace('.', '');
    const resolvedType = (() => {
      const semanticTypes = new Set(['handout', 'resource', 'other']);
      if (semanticTypes.has(normalizedType) && actualExt) {
        return actualExt;
      }
      return normalizedType;
    })();

    switch (resolvedType) {
      case 'pdf': {
        const data = await (pdfParse as any)(buffer);
        return this.normalizeExtractedText(data.text || '', 120000);
      }
      case 'doc':
      case 'docx': {
        try {
          const result = await mammoth.extractRawText({ buffer });
          const text = this.normalizeExtractedText(result.value || '', 120000);
          if (text) return text;
        } catch {
          // Fall back to text-safe binary decoding below.
        }
        return this.normalizeExtractedText(buffer.toString('latin1'), 120000);
      }
      case 'ppt':
      case 'pptx': {
        const text = await this.extractTextFromOfficeZip(filePath, fileName, 120000);
        if (text) return text;
        return this.normalizeExtractedText(buffer.toString('latin1'), 120000);
      }
      case 'rtf':
      case 'txt':
      case 'md':
      case 'notes':
      case 'transcript':
      case 'srt':
      case 'vtt':
      case 'csv':
      case 'tsv':
      case 'json':
      case 'xml':
      case 'yaml':
      case 'yml':
      case 'html':
      case 'htm':
      case 'log':
      case 'ini':
        return this.normalizeExtractedText(buffer.toString('utf-8'), 120000);
      case 'video':
      case 'mp4':
      case 'mov':
      case 'avi':
      case 'mkv':
      case 'webm':
        return `Video resource: ${path.basename(filePath)}. Transcript extraction is handled asynchronously.`;
      default:
        // Try PDF parse for unknown types that might be PDF-like, then fall back to latin1
        try {
          const data = await (pdfParse as any)(buffer);
          if (data?.text && data.text.trim().length > 50) {
            return this.normalizeExtractedText(data.text, 120000);
          }
        } catch { /* not a PDF */ }
        return this.normalizeExtractedText(buffer.toString('latin1'), 120000);
    }
  }

  /**
   * AI Metadata Extraction
   */
  private async analyzeContent(text: string, workspace: string): Promise<ExtractionResult> {
    // Truncate for AI prompt if too large (simulated limitation)
    const promptText = text.slice(0, 15000); 
    
    const prompt = `
      Analyze the following academic text for the '${workspace}' workspace.
      
      Provide a JSON response with:
      1. summary: A concise 3-paragraph summary.
      2. chapters: A list of main chapter titles or topic headings found.
      3. keywords: A list of 10 key academic terms.
      4. subject: The main academic subject.
      5. topics: A list of sub-topics covered.

      Text:
      ${promptText}
      
      Response Format (JSON only):
      {
        "summary": "...",
        "chapters": ["..."],
        "keywords": ["..."],
        "subject": "...",
        "topics": ["..."]
      }
    `;

    try {
        const responseText = await this.aiService.chat({
            messages: [{ role: 'user', content: prompt }]
        });
        
        // Clean markdown code blocks if present
        const jsonStr = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(jsonStr) as ExtractionResult;
    } catch (e) {
        this.logger.warn('AI Analysis failed, falling back to basic metadata', e);
        return {
            text,
            summary: text.slice(0, 200) + '...',
            chapters: [],
            keywords: [],
            subject: workspace,
            topics: []
        };
    }
  }

  private normalizeChunkInput(text: string): string {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\t ]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  private splitIntoSegments(text: string): string[] {
    if (!text) return [];

    const paragraphs = text
      .split(/\n\n+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    const segments: string[] = [];
    for (const paragraph of paragraphs) {
      const sentences = paragraph
        .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
        .map((part) => part.trim())
        .filter((part) => part.length > 0);

      if (sentences.length === 0) {
        segments.push(paragraph);
        continue;
      }

      segments.push(...sentences);
    }

    return segments;
  }

  private splitLongSegment(segment: string, maxChars: number): string[] {
    if (segment.length <= maxChars) return [segment];

    const words = segment.split(/\s+/).filter(Boolean);
    const result: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
        continue;
      }

      if (current) {
        result.push(current);
      }

      if (word.length > maxChars) {
        const splitWordCount = Math.ceil(word.length / maxChars);
        for (let i = 0; i < splitWordCount; i += 1) {
          const start = i * maxChars;
          result.push(word.slice(start, start + maxChars));
        }
        current = '';
      } else {
        current = word;
      }
    }

    if (current) result.push(current);
    return result;
  }

  private tailForOverlap(value: string, overlapChars: number): string {
    const safe = String(value || '').trim();
    if (!safe || overlapChars <= 0) return '';
    if (safe.length <= overlapChars) return safe;

    const tail = safe.slice(safe.length - overlapChars);
    const boundary = tail.search(/[.!?]\s+/);
    if (boundary >= 0 && boundary + 2 < tail.length) {
      return tail.slice(boundary + 2).trim();
    }
    return tail.trim();
  }

  private chunkText(text: string): ChunkDraft[] {
    const normalized = this.normalizeChunkInput(text);
    if (!normalized) return [];

    const { targetChars, maxChars, minChars, overlapChars } = this.chunkConfig;
    const rawSegments = this.splitIntoSegments(normalized);
    const segments = rawSegments.flatMap((segment) => this.splitLongSegment(segment, maxChars));
    if (segments.length === 0) return [];

    const baseChunks: string[] = [];
    let current = '';

    for (const segment of segments) {
      const piece = segment.trim();
      if (!piece) continue;

      const candidate = current ? `${current} ${piece}` : piece;
      if (candidate.length <= targetChars) {
        current = candidate;
        continue;
      }

      if (current.length >= minChars || current.length + piece.length > maxChars) {
        baseChunks.push(current);
        current = piece;
      } else {
        current = candidate;
      }

      if (current.length >= maxChars) {
        baseChunks.push(current);
        current = '';
      }
    }

    if (current) {
      if (current.length < minChars && baseChunks.length > 0) {
        baseChunks[baseChunks.length - 1] = `${baseChunks[baseChunks.length - 1]} ${current}`.trim().slice(0, maxChars);
      } else {
        baseChunks.push(current);
      }
    }

    const drafts: ChunkDraft[] = [];
    let cursor = 0;

    baseChunks.forEach((baseChunk, index) => {
      const overlap = index > 0 ? this.tailForOverlap(baseChunks[index - 1], overlapChars) : '';
      const overlapLen = overlap ? overlap.length : 0;

      const merged = overlap
        ? `${overlap}\n${baseChunk}`
        : baseChunk;

      const content = merged.slice(0, maxChars).trim();
      if (!content || content.length < minChars) {
        return;
      }

      const charStart = Math.max(0, cursor - overlapLen);
      const charEnd = charStart + content.length;
      cursor += Math.max(baseChunk.length, 1);

      drafts.push({
        content,
        index: drafts.length,
        charStart,
        charEnd,
        overlapWithPrevious: overlapLen,
      });
    });

    return drafts;
  }

  private isChunkUseful(content: string): boolean {
    const text = String(content || '').trim();
    if (!text) return false;
    if (text.length < 60) return false; // Relaxed from minChars (120) — short but valid chunks are OK

    const alphaNum = text.match(/[a-z0-9]/gi)?.length || 0;
    if ((alphaNum / Math.max(text.length, 1)) < 0.30) return false; // Relaxed from 0.45 for math-heavy content

    const words = text
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.replace(/[^a-z0-9]/g, ''))
      .filter((word) => word.length >= 2);

    if (words.length < 6) return false; // Relaxed from 12
    if (new Set(words).size < 4) return false; // Relaxed from 8

    return true;
  }

  private findChapterForChunk(chunk: string, chapters: string[]): string {
    // Basic heuristic: check if chunk contains chapter title
    return chapters.find(c => chunk.includes(c)) || 'General';
  }

  private async buildChunkPayload(
    chunks: ChunkDraft[],
    chapters: string[],
    keywords: string[],
  ): Promise<Array<{ content: string; index: number; metadata: any; embedding?: number[]; embeddingModel?: string }>> {
    const embeddingModel = process.env.KB_EMBEDDING_MODEL || 'text-embedding-004';
    const shouldEmbed = String(process.env.KB_EMBEDDINGS_ENABLED || 'true').toLowerCase() !== 'false';

    const usefulChunks = chunks
      .map((chunk, index) => ({
        ...chunk,
        index: Number.isFinite(Number(chunk.index)) ? Number(chunk.index) : index,
      }))
      .filter((chunk) => this.isChunkUseful(chunk.content));

    if (usefulChunks.length === 0) {
      return [];
    }

    return this.mapWithConcurrency(usefulChunks, 3, async (chunk, index) => {
      const content = String(chunk.content || '').trim();
      const approxTokens = Math.ceil(content.length / 4);
      const metadata = {
        chapter: this.findChapterForChunk(content, chapters),
        keywords: keywords.slice(0, 8),
        chunkVersion: 'v2',
        chunkCharLength: content.length,
        approxTokenCount: approxTokens,
        charStart: chunk.charStart,
        charEnd: chunk.charEnd,
        overlapWithPrevious: chunk.overlapWithPrevious,
      };

      if (!shouldEmbed) {
        return { content, index: chunk.index, metadata };
      }

      try {
        const embedding = await this.ragRetrievalService.generateEmbedding(content.slice(0, 4000));
        if (Array.isArray(embedding) && embedding.length > 0) {
          return { content, index: chunk.index, metadata, embedding, embeddingModel };
        }
      } catch (err: any) {
        this.logger.warn(`Chunk embedding failed at index ${index}: ${err?.message || err}`);
      }

      return { content, index: chunk.index, metadata };
    });
  }

  private async mapWithConcurrency<T, R>(
    items: T[],
    concurrency: number,
    worker: (item: T, index: number) => Promise<R>,
  ): Promise<R[]> {
    const safeConcurrency = Math.max(1, Math.min(concurrency, 8));
    const result: R[] = new Array(items.length);
    let cursor = 0;

    const runner = async () => {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= items.length) return;
        result[index] = await worker(items[index], index);
      }
    };

    await Promise.all(Array.from({ length: Math.min(safeConcurrency, items.length) }, () => runner()));
    return result;
  }
}
