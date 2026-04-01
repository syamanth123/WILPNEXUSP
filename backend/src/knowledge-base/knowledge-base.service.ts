import { Inject, Injectable, Logger } from "@nestjs/common";
import { Pool } from "pg";
import { unlinkSync, existsSync } from "fs";
import { join } from "path";
import { KbContentSection, KbResourceType } from "./dto/create-kb.dto";

@Injectable()
export class KnowledgeBaseService {
  private readonly logger = new Logger(KnowledgeBaseService.name);
  private readonly processingStatuses = new Set(['pending', 'processing', 'indexed', 'failed']);
  private readonly parseStatuses = new Set(['pending', 'uploaded', 'parsing', 'parsed', 'processing', 'completed', 'cached', 'failed']);

  constructor(@Inject("PG_POOL") private pool: Pool) {}

  async onModuleInit() {
    // Ensure all required columns exist
    const alterStatements = [
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS transcript TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS description TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS parsed_content TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS chapters TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS summary TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS parse_status TEXT NOT NULL DEFAULT 'pending'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS syllabus_modules JSONB`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS chapters_structure JSONB`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS is_primary_handout BOOLEAN DEFAULT FALSE`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_status TEXT DEFAULT 'pending'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS keywords TEXT[]`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS processing_status TEXT DEFAULT 'pending'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS processing_error TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS content_section TEXT DEFAULT 'RESOURCE'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS resource_type TEXT DEFAULT 'RESOURCE'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS chapter_id TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS topic_id TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS subtopic_id TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS linked_module_ids TEXT[] DEFAULT '{}'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS linked_topic_ids TEXT[] DEFAULT '{}'`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_approved_by TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_approved_at TIMESTAMPTZ`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_requested_at TIMESTAMPTZ`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_notes TEXT`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS ingestion_attempts INT DEFAULT 0`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS ingestion_last_started_at TIMESTAMPTZ`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS ingestion_last_completed_at TIMESTAMPTZ`,
      `ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS ingestion_last_error TEXT`,
      `ALTER TABLE knowledge_base_chunks ADD COLUMN IF NOT EXISTS embedding JSONB`,
      `ALTER TABLE knowledge_base_chunks ADD COLUMN IF NOT EXISTS embedding_model TEXT`,
    ];
    for (const sql of alterStatements) {
      try { await this.pool.query(sql); } catch { /* ignore */ }
    }
    
    // Create new tables for AI chunks and Assessment
    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS knowledge_base_chunks (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          kb_id UUID REFERENCES knowledge_base(id) ON DELETE CASCADE,
          content TEXT,
          chunk_index INT,
          metadata JSONB,
          embedding JSONB,
          embedding_model TEXT,
          created_at TIMESTAMP DEFAULT NOW()
        );
      `);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_kb_chunks_kb_id ON knowledge_base_chunks(kb_id);`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_kb_chunks_chunk_index ON knowledge_base_chunks(kb_id, chunk_index);`);
      
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS assessment_sessions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          student_email TEXT,
          subject TEXT,
          topic TEXT,
          config JSONB,
          questions JSONB,
          created_at TIMESTAMP DEFAULT NOW()
        );
      `);
    } catch { /* ignore */ }

    try {
      await this.pool.query(
        `CREATE INDEX IF NOT EXISTS idx_kb_workspace_parse ON knowledge_base (workspace, parse_status)`,
      );
      await this.pool.query(
        `CREATE INDEX IF NOT EXISTS idx_kb_workspace_section ON knowledge_base (workspace, content_section)`,
      );
      await this.pool.query(
        `CREATE INDEX IF NOT EXISTS idx_kb_section_processing ON knowledge_base (content_section, processing_status)`,
      );
    } catch { /* ignore */ }

    // Backfill legacy rows that used only file_type='handout'.
    try {
      await this.pool.query(
        `UPDATE knowledge_base
         SET content_section = 'HANDOUT',
             resource_type = 'HANDOUT'
         WHERE LOWER(COALESCE(file_type, '')) = 'handout'
           AND COALESCE(content_section, 'RESOURCE') <> 'HANDOUT'`,
      );
    } catch { /* ignore */ }

    try {
      await this.pool.query(
        `UPDATE knowledge_base
         SET processing_status = 'indexed'
         WHERE processing_status = 'processed'`,
      );
    } catch { /* ignore */ }
  }

  private buildSectionWhereClause(section: KbContentSection, alias = ""): string {
    const prefix = alias ? `${alias}.` : "";
    if (section === "HANDOUT") {
      return `(
        COALESCE(${prefix}content_section, '') = 'HANDOUT'
        OR COALESCE(${prefix}resource_type, '') = 'HANDOUT'
        OR LOWER(COALESCE(${prefix}file_type, '')) = 'handout'
      )`;
    }

    return `(
      COALESCE(${prefix}content_section, '') = 'RESOURCE'
      OR (
        COALESCE(${prefix}content_section, '') = ''
        AND LOWER(COALESCE(${prefix}file_type, '')) <> 'handout'
      )
    )`;
  }

  private normalizeProcessingStatus(row: any): string {
    const processing = String(row?.processing_status || '').toLowerCase();
    if (processing === 'pending' || processing === 'processing' || processing === 'indexed' || processing === 'failed') {
      return processing;
    }
    if (processing === 'processed') return 'indexed';

    const parse = String(row?.parse_status || '').toLowerCase();
    if (parse === 'uploaded') return 'pending';
    if (parse === 'parsing' || parse === 'processing') return 'processing';
    if (parse === 'parsed') return 'processing';
    if (parse === 'completed' || parse === 'cached') return 'indexed';
    if (parse === 'failed') return 'failed';
    return 'pending';
  }

  private normalizeLifecycleStatus(row: any): 'uploaded' | 'parsing' | 'parsed' | 'indexing' | 'indexed' | 'failed' {
    const parse = String(row?.parse_status || '').toLowerCase();
    const processing = String(row?.processing_status || '').toLowerCase();

    if (processing === 'failed' || parse === 'failed') return 'failed';
    if (processing === 'indexed') return 'indexed';
    if (parse === 'uploaded') return 'uploaded';
    if (parse === 'parsing' || parse === 'processing') return 'parsing';
    if (parse === 'parsed' && (processing === 'processing' || processing === 'pending' || !processing)) {
      return 'indexing';
    }
    if (parse === 'parsed') return 'parsed';
    if ((parse === 'completed' || parse === 'cached') && processing === 'processing') return 'indexing';
    if (processing === 'processing') return 'indexing';
    if (parse === 'pending' && (processing === 'pending' || !processing)) return 'uploaded';

    return 'uploaded';
  }

  private normalizeParseStatus(status: string | undefined): string {
    const normalized = String(status || '').trim().toLowerCase();
    if (this.parseStatuses.has(normalized)) return normalized;
    return 'pending';
  }

  private normalizeExplicitProcessingStatus(status: string | undefined): 'pending' | 'processing' | 'indexed' | 'failed' {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'processed') return 'indexed';
    if (this.processingStatuses.has(normalized)) {
      return normalized as 'pending' | 'processing' | 'indexed' | 'failed';
    }
    return 'pending';
  }

  private normalizeSection(section?: KbContentSection, fileType?: string): KbContentSection {
    const normalized = String(section || '').toUpperCase();
    if (normalized === 'HANDOUT') return 'HANDOUT';
    if (String(fileType || '').trim().toLowerCase() === 'handout') return 'HANDOUT';
    return 'RESOURCE';
  }

  private normalizeResourceType(type?: KbResourceType, section?: KbContentSection): KbResourceType {
    const normalized = String(type || '').toUpperCase();
    if (
      normalized === 'HANDOUT'
      || normalized === 'RESOURCE'
      || normalized === 'VIDEO'
      || normalized === 'VIDEO_TRANSCRIPT'
      || normalized === 'PPT'
      || normalized === 'TRANSCRIPT'
      || normalized === 'NOTES'
      || normalized === 'OTHER'
    ) {
      return normalized as KbResourceType;
    }
    return section === 'HANDOUT' ? 'HANDOUT' : 'RESOURCE';
  }

  private normalizeOptionalText(value?: string): string | null {
    const normalized = String(value || '').trim();
    return normalized.length > 0 ? normalized : null;
  }

  private normalizeStringArray(value?: string[]): string[] {
    if (!Array.isArray(value)) return [];
    return Array.from(new Set(value.map((entry) => String(entry || '').trim()).filter((entry) => entry.length > 0)));
  }

  async findAll(workspace?: string, section?: KbContentSection) {
    // Keep list payload lightweight; large parsed/transcript content is fetched via dedicated endpoints.
    let sql = `SELECT
      id,
      title,
      description,
      file_type,
      file_url,
      file_name,
      file_size,
      workspace,
      uploaded_by,
      created_at,
      parse_status,
      processing_status,
      processing_error,
      syllabus_modules,
      chapters_structure,
      is_primary_handout,
      content_section,
      resource_type,
      chapter_id,
      topic_id,
      subtopic_id,
      linked_module_ids,
      linked_topic_ids,
      extraction_status,
      ingestion_attempts,
      ingestion_last_started_at,
      ingestion_last_completed_at,
      ingestion_last_error
    FROM knowledge_base`;
    const params: any[] = [];

    if (workspace) {
      sql += ` WHERE workspace = $1`;
      params.push(workspace);
    }

    if (section) {
      sql += params.length === 0 ? ` WHERE ` : ` AND `;
      sql += this.buildSectionWhereClause(section);
    }

    sql += ` ORDER BY created_at DESC`;

    const { rows } = await this.pool.query(sql, params);
    return rows.map((row) => ({
      ...row,
      processing_status: this.normalizeProcessingStatus(row),
    }));
  }

  async findBySection(section: KbContentSection, workspace?: string) {
    return this.findAll(workspace, section);
  }

  async getSectionProcessingSummary(workspace?: string) {
    let sql = `SELECT * FROM knowledge_base`;
    const params: any[] = [];

    if (workspace) {
      sql += ` WHERE workspace = $1`;
      params.push(workspace);
    }

    const { rows } = await this.pool.query(sql, params);
    const base = {
      HANDOUT: { pending: 0, processing: 0, indexed: 0, processed: 0, failed: 0, total: 0 },
      RESOURCE: { pending: 0, processing: 0, indexed: 0, processed: 0, failed: 0, total: 0 },
    };

    for (const row of rows) {
      const section = (
        String(row.content_section || '').toUpperCase() === 'HANDOUT'
        || String(row.resource_type || '').toUpperCase() === 'HANDOUT'
        || String(row.file_type || '').toLowerCase() === 'handout'
      )
        ? 'HANDOUT'
        : 'RESOURCE';
      const status = this.normalizeProcessingStatus(row) as 'pending' | 'processing' | 'indexed' | 'failed';
      base[section][status] += 1;
      if (status === 'indexed') {
        base[section].processed += 1;
      }
      base[section].total += 1;
    }

    return base;
  }

  async create(data: {
    title: string;
    file_type: string;
    file_url: string;
    file_name: string;
    file_size: number;
    workspace: string;
    uploaded_by: string;
    content_section?: KbContentSection;
    resource_type?: KbResourceType;
    chapter_id?: string;
    topic_id?: string;
    subtopic_id?: string;
    linked_module_ids?: string[];
    linked_topic_ids?: string[];
  }) {
    const contentSection = this.normalizeSection(data.content_section, data.file_type);
    const resourceType = this.normalizeResourceType(data.resource_type, contentSection);
    const chapterId = this.normalizeOptionalText(data.chapter_id);
    const topicId = this.normalizeOptionalText(data.topic_id);
    const subtopicId = this.normalizeOptionalText(data.subtopic_id);
    const linkedModuleIds = this.normalizeStringArray(data.linked_module_ids);
    const linkedTopicIds = this.normalizeStringArray(data.linked_topic_ids);

    const { rows } = await this.pool.query(
      `INSERT INTO knowledge_base (
         title, file_type, file_url, file_name, file_size, workspace, uploaded_by, parse_status,
         content_section, resource_type, chapter_id, topic_id, subtopic_id, linked_module_ids, linked_topic_ids,
         processing_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, $11, $12, $13, $14, 'pending')
       RETURNING *`,
      [
        data.title,
        data.file_type,
        data.file_url,
        data.file_name,
        data.file_size,
        data.workspace,
        data.uploaded_by,
        contentSection,
        resourceType,
        chapterId,
        topicId,
        subtopicId,
        linkedModuleIds,
        linkedTopicIds,
      ],
    );

    return rows[0];
  }

  async remove(id: string) {
    const { rows } = await this.pool.query(
      `SELECT file_url FROM knowledge_base WHERE id = $1`,
      [id],
    );

    if (rows[0]?.file_url) {
      const filePath = join(process.cwd(), rows[0].file_url);
      if (existsSync(filePath)) {
        try {
          unlinkSync(filePath);
        } catch { /* ignore */ }
      }
    }

    await this.pool.query(`DELETE FROM knowledge_base WHERE id = $1`, [id]);
    return { deleted: true };
  }

  async findOne(id: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM knowledge_base WHERE id = $1`,
      [id],
    );
    return rows[0] || null;
  }

  async findLatestHandoutByWorkspace(workspace: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM knowledge_base 
       WHERE (
         COALESCE(content_section, '') = 'HANDOUT'
         OR COALESCE(resource_type, '') = 'HANDOUT'
         OR LOWER(COALESCE(file_type, '')) = 'handout'
       )
       AND workspace = $1 
       AND parse_status IN ('completed', 'cached')
       ORDER BY created_at DESC 
       LIMIT 1`,
      [workspace],
    );
    return rows[0] || null;
  }

  async updateTranscript(id: string, transcript: string) {
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base SET transcript = $2 WHERE id = $1 RETURNING *`,
      [id, transcript],
    );
    return rows[0] || null;
  }

  async updateProcessingStatus(id: string, status: string, error?: string) {
    const normalizedStatus = this.normalizeExplicitProcessingStatus(status);

    const updateSqlByStatus: Record<string, string> = {
      processing: `
        UPDATE knowledge_base
        SET processing_status = $1,
            processing_error = $2,
            ingestion_last_error = $2,
            ingestion_last_started_at = NOW(),
            ingestion_last_completed_at = NULL,
            ingestion_attempts = COALESCE(ingestion_attempts, 0) + 1
        WHERE id = $3
      `,
      indexed: `
        UPDATE knowledge_base
        SET processing_status = $1,
            processing_error = NULL,
            ingestion_last_error = NULL,
            ingestion_last_completed_at = NOW()
        WHERE id = $3
      `,
      failed: `
        UPDATE knowledge_base
        SET processing_status = $1,
            processing_error = $2,
            ingestion_last_error = $2,
            ingestion_last_completed_at = NOW()
        WHERE id = $3
      `,
      pending: `
        UPDATE knowledge_base
        SET processing_status = $1,
            processing_error = $2,
            ingestion_last_error = $2
        WHERE id = $3
      `,
    };

    const sql = updateSqlByStatus[String(normalizedStatus)] || updateSqlByStatus.pending;
    await this.pool.query(
      sql,
      [normalizedStatus, error || null, id]
    );
  }

  async resetForRetry(id: string) {
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base
       SET processing_status = 'pending',
           processing_error = NULL,
           parse_status = 'pending',
           ingestion_last_started_at = NULL,
           ingestion_last_completed_at = NULL,
           ingestion_last_error = NULL
       WHERE id = $1
       RETURNING *`,
      [id],
    );

    return rows[0] || null;
  }

  /** Store AI-parsed content, chapters, and summary */
  async updateParsedContent(
    id: string,
    data: { parsedContent?: string; chapters?: string; summary?: string; parseStatus?: string; keywords?: string[] },
  ) {
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;

    // Helper to add field dynamically
    const addField = (col: string, val: any) => {
      fields.push(`${col} = $${i++}`);
      values.push(val);
    };

    if (data.parsedContent !== undefined) addField('parsed_content', data.parsedContent);
    if (data.chapters !== undefined) addField('chapters', data.chapters);
    if (data.summary !== undefined) addField('summary', data.summary);
    if (data.parseStatus !== undefined) addField('parse_status', data.parseStatus);
    if (data.keywords !== undefined) addField('keywords', data.keywords);

    if (fields.length === 0) return null;

    values.push(id);
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base
       SET ${fields.join(', ')}
       WHERE id = $${i}
       RETURNING *`,
      values,
    );
    return rows[0] || null;
  }

  /** Update parse status only */
  async updateParseStatus(id: string, status: string) {
    await this.pool.query(
      `UPDATE knowledge_base SET parse_status = $2 WHERE id = $1`,
      [id, this.normalizeParseStatus(status)],
    );
  }

  async getIngestionStatus(id: string) {
    const { rows } = await this.pool.query(
      `SELECT
         id,
         title,
         file_name,
         workspace,
         parse_status,
         processing_status,
         processing_error,
         ingestion_attempts,
         ingestion_last_started_at,
         ingestion_last_completed_at,
         ingestion_last_error,
         created_at
       FROM knowledge_base
       WHERE id = $1
       LIMIT 1`,
      [id],
    );

    const row = rows[0];
    if (!row) return null;

    const processingStatus = this.normalizeProcessingStatus(row);
    const parseStatus = this.normalizeParseStatus(row.parse_status);
    const lifecycleStatus = this.normalizeLifecycleStatus(row);
    const attempts = Number(row.ingestion_attempts);

    return {
      id: row.id,
      title: row.title,
      file_name: row.file_name,
      workspace: row.workspace,
      parse_status: parseStatus,
      processing_status: processingStatus,
      lifecycle_status: lifecycleStatus,
      processing_error: row.processing_error || null,
      ingestion_attempts: Number.isFinite(attempts) ? attempts : 0,
      ingestion_last_started_at: row.ingestion_last_started_at || null,
      ingestion_last_completed_at: row.ingestion_last_completed_at || null,
      ingestion_last_error: row.ingestion_last_error || null,
      can_retry: lifecycleStatus === 'failed',
      last_updated_at: row.ingestion_last_completed_at || row.ingestion_last_started_at || row.created_at,
    };
  }

  /** Store AI-extracted structured syllabus modules JSON */
  async updateSyllabusModules(id: string, modules: any) {
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base SET syllabus_modules = $2::jsonb WHERE id = $1 RETURNING *`,
      [id, JSON.stringify(modules)],
    );
    return rows[0] || null;
  }

  /** Get all handout items with extracted syllabus modules for a workspace */
  async findSyllabusModules(workspace?: string) {
    let sql = `SELECT id, title, file_type, file_name, workspace, syllabus_modules, chapters, summary, parse_status
               FROM knowledge_base
               WHERE syllabus_modules IS NOT NULL
                 AND (
                   COALESCE(content_section, '') = 'HANDOUT'
                   OR COALESCE(resource_type, '') = 'HANDOUT'
                   OR LOWER(COALESCE(file_type, '')) = 'handout'
                 )`;
    const params: any[] = [];
    if (workspace) {
      sql += ` AND workspace = $1`;
      params.push(workspace);
    }
    sql += ` ORDER BY created_at DESC`;
    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  /** Get all KB items with parsed content for a workspace (for AI tutor) */
  async findAllWithContent(workspace?: string) {
    let sql = `SELECT id, title, file_type, file_name, workspace, parsed_content,
                      chapters, summary, transcript, parse_status
               FROM knowledge_base`;
    const params: any[] = [];
    if (workspace) {
      sql += ` WHERE workspace = $1`;
      params.push(workspace);
    }
    sql += ` ORDER BY created_at DESC`;
    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  /**
   * Batch insert chunks for AI processing
   */
  async saveChunks(
    kbId: string,
    chunks: {
      content: string;
      index: number;
      metadata: any;
      embedding?: number[];
      embeddingModel?: string;
    }[],
  ) {
    if (chunks.length === 0) return;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      
      // Clear existing chunks for this file to avoid duplicates on re-process
      await client.query('DELETE FROM knowledge_base_chunks WHERE kb_id = $1', [kbId]);

      // Bulk insert
      const query = `
        INSERT INTO knowledge_base_chunks (kb_id, content, chunk_index, metadata, embedding, embedding_model)
        SELECT * FROM UNNEST($1::uuid[], $2::text[], $3::int[], $4::jsonb[], $5::jsonb[], $6::text[])
      `;

      await client.query(query, [
        chunks.map(() => kbId),
        chunks.map(c => c.content),
        chunks.map(c => c.index),
        chunks.map(c => JSON.stringify(c.metadata || {})),
        chunks.map(c => (Array.isArray(c.embedding) && c.embedding.length > 0 ? JSON.stringify(c.embedding) : null)),
        chunks.map(c => c.embeddingModel || null),
      ]);

      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  private asObject(value: any): Record<string, any> {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  private firstObject(value: any): Record<string, any> {
    if (Array.isArray(value) && value.length > 0) {
      return this.asObject(value[0]);
    }
    return this.asObject(value);
  }

  private firstString(...values: any[]): string | undefined {
    for (const value of values) {
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.length > 0) return trimmed;
      }
      if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value);
      }
    }
    return undefined;
  }

  private normalizeWebhookStatus(rawStatus: string | undefined, hasError: boolean): 'failed' | 'queued' | 'processing' | 'completed' | 'unknown' {
    if (hasError) return 'failed';
    const status = String(rawStatus || '').trim().toLowerCase();
    if (!status) return 'unknown';
    if (/fail|error|rejected|cancel/.test(status)) return 'failed';
    if (/queue|accepted|pending/.test(status)) return 'queued';
    if (/process|running|working|in_progress/.test(status)) return 'processing';
    if (/complete|success|done|indexed|finished|ok/.test(status)) return 'completed';
    return 'unknown';
  }

  private normalizeKeywords(rawKeywords: any): string[] | undefined {
    if (!rawKeywords) return undefined;
    if (Array.isArray(rawKeywords)) {
      const values = rawKeywords
        .map((value: any) => String(value || '').trim())
        .filter((value: string) => value.length > 0);
      return values.length > 0 ? values : undefined;
    }
    if (typeof rawKeywords === 'string') {
      const values = rawKeywords
        .split(/[\n,;|]/)
        .map(part => part.trim())
        .filter(part => part.length > 0);
      return values.length > 0 ? values : undefined;
    }
    return undefined;
  }

  private normalizeChapters(rawChapters: any): string | undefined {
    if (rawChapters == null) return undefined;
    if (typeof rawChapters === 'string') {
      const trimmed = rawChapters.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    }
    try {
      return JSON.stringify(rawChapters);
    } catch {
      return undefined;
    }
  }

  private normalizeChunks(rawChunks: any): {
    content: string;
    index: number;
    metadata: any;
    embedding?: number[];
    embeddingModel?: string;
  }[] {
    if (!Array.isArray(rawChunks)) return [];

    return rawChunks
      .map((chunk: any, idx: number) => {
        const chunkObj = this.asObject(chunk);
        const content = this.firstString(chunkObj.content, chunkObj.text, chunkObj.chunk, chunkObj.body) || '';
        const indexRaw = chunkObj.index ?? chunkObj.chunk_index ?? idx;
        const index = Number.isFinite(Number(indexRaw)) ? Number(indexRaw) : idx;
        const metadata = this.asObject(chunkObj.metadata);
        const embedding = Array.isArray(chunkObj.embedding)
          ? chunkObj.embedding
            .map((value: any) => Number(value))
            .filter((value: number) => Number.isFinite(value))
          : undefined;
        const embeddingModel = this.firstString(chunkObj.embeddingModel, chunkObj.embedding_model);

        return {
          content: content.trim(),
          index,
          metadata,
          embedding: embedding && embedding.length > 0 ? embedding : undefined,
          embeddingModel,
        };
      })
      .filter(chunk => chunk.content.length > 0);
  }

  private normalizeWebhookEnvelope(payload: any): {
    fileId?: string;
    status: 'failed' | 'queued' | 'processing' | 'completed' | 'unknown';
    error?: string;
    data: Record<string, any>;
  } {
    const root = this.firstObject(payload);
    const nestedData = this.firstObject(root.data || root.result || root.output || root.payload || {});
    const data = {
      ...root,
      ...nestedData,
    };

    const rootMeta = this.asObject(root.metadata);
    const dataMeta = this.asObject(data.metadata);

    const fileId = this.firstString(
      root.fileId,
      root.file_id,
      root.kbId,
      root.kb_id,
      data.fileId,
      data.file_id,
      data.kbId,
      data.kb_id,
      rootMeta.fileId,
      rootMeta.file_id,
      rootMeta.kbId,
      rootMeta.kb_id,
      dataMeta.fileId,
      dataMeta.file_id,
      dataMeta.kbId,
      dataMeta.kb_id,
    );

    const error = this.firstString(
      root.error,
      root.error_message,
      data.error,
      data.error_message,
      dataMeta.error,
      dataMeta.error_message,
    );
    const rawStatus = this.firstString(
      root.status,
      root.state,
      data.status,
      data.state,
      data.parse_status,
      data.parseStatus,
    );
    const status = this.normalizeWebhookStatus(rawStatus, Boolean(error));

    return { fileId, status, error, data };
  }

  /**
   * Handle Webhook from N8N (or other external processors)
   */
  async handleN8nWebhook(payload: any) {
    const normalized = this.normalizeWebhookEnvelope(payload);
    const fileId = normalized.fileId;

    if (!fileId) {
      this.logger.warn('Received n8n webhook without fileId; ignoring payload.');
      return {
        success: false,
        processed: false,
        message: 'Missing fileId in webhook payload',
      };
    }

    if (normalized.status === 'failed' || normalized.error) {
      await this.updateParseStatus(fileId, 'failed');
      await this.updateProcessingStatus(fileId, 'failed', normalized.error || 'Unknown N8N error');
      return {
        success: true,
        processed: false,
        fileId,
        status: 'failed',
      };
    }

    const data = normalized.data;
    const parsedContent = this.firstString(
      data.parsed_content,
      data.parsedContent,
      data.extracted_text,
      data.extractedText,
      data.text,
      data.content,
      data.transcript,
    );
    const summary = this.firstString(data.summary, data.abstract, data.overview);
    const chapters = this.normalizeChapters(data.chapters ?? data.chapter_list ?? data.outline);
    const keywords = this.normalizeKeywords(data.keywords ?? data.tags);
    const syllabusModules = data.syllabus_modules ?? data.syllabusModules;
    const chunks = this.normalizeChunks(data.chunks ?? data.chunked_content ?? data.vector_chunks);
    const transcript = this.firstString(data.transcript, data.video_transcript, data.caption_text);

    const hasParsedUpdate = [parsedContent, summary, chapters, keywords].some(value => value !== undefined);
    const hasSyllabus = syllabusModules !== undefined;
    const hasChunks = chunks.length > 0;

    if (transcript) {
      await this.updateTranscript(fileId, transcript);
    }

    if (hasParsedUpdate) {
      await this.updateParsedContent(fileId, {
        parsedContent,
        summary,
        chapters,
        keywords,
        parseStatus: 'completed',
      });
    }

    if (hasSyllabus) {
      await this.updateSyllabusModules(fileId, syllabusModules);
      const maybeChapters =
        (typeof syllabusModules === 'object' && syllabusModules && !Array.isArray(syllabusModules))
          ? (syllabusModules as any).chapters
          : undefined;
      if (Array.isArray(maybeChapters) && maybeChapters.length > 0) {
        await this.updateChaptersStructure(fileId, maybeChapters, 'needs_review');
      }
    }

    if (hasChunks) {
      await this.saveChunks(fileId, chunks);
    }

    if (hasParsedUpdate || hasSyllabus || hasChunks) {
      if (!hasParsedUpdate) {
        await this.updateParseStatus(fileId, 'completed');
      }
      await this.updateProcessingStatus(fileId, 'indexed');
      return {
        success: true,
        processed: true,
        fileId,
        status: 'indexed',
        chunksSaved: chunks.length,
      };
    }

    if (normalized.status === 'completed') {
      await this.updateParseStatus(fileId, 'failed');
      await this.updateProcessingStatus(fileId, 'failed', 'N8N reported completion without parsed content or chunks');
      return {
        success: true,
        processed: false,
        fileId,
        status: 'failed',
        message: 'Completion callback received without usable payload',
      };
    }

    if (normalized.status === 'queued' || normalized.status === 'processing') {
      await this.updateParseStatus(fileId, 'processing');
      await this.updateProcessingStatus(fileId, 'processing');
      return {
        success: true,
        processed: false,
        fileId,
        status: 'processing',
      };
    }

    return {
      success: true,
      processed: false,
      fileId,
      status: 'pending',
      message: 'Webhook received without extracted payload',
    };
  }

  /** ══════════════════════════════════════════════════════════════════
      EXTRACTION WORKFLOW METHODS (Faculty Approval)
      ══════════════════════════════════════════════════════════════════ */

  /**
   * Mark a file as the primary syllabus/handout for a workspace
   * Automatically unmarks any other handout in that workspace
   */
  async markAsPrimaryHandout(id: string, workspace: string): Promise<any> {
    // Use transaction: first unmark others, then mark this one
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      // Unmark any existing primary handout in this workspace
      await client.query(
        `UPDATE knowledge_base
         SET is_primary_handout = false
         WHERE workspace = $1 AND is_primary_handout = true`,
        [workspace]
      );

      // Mark the selected file as primary
      const { rows } = await client.query(
        `UPDATE knowledge_base
         SET is_primary_handout = true
         WHERE id = $1 AND workspace = $2
         RETURNING *`,
        [id, workspace]
      );

      await client.query("COMMIT");
      return rows[0] || null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Unmark a file as primary handout (revert it to supporting file status)
   */
  async unmarkPrimaryHandout(id: string): Promise<any> {
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base
       SET is_primary_handout = false
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Get the current primary handout for a workspace
   */
  async getPrimaryHandout(workspace: string): Promise<any> {
    const { rows } = await this.pool.query(
      `SELECT *
       FROM knowledge_base
       WHERE workspace = $1 AND is_primary_handout = true
       LIMIT 1`,
      [workspace]
    );
    return rows[0] || null;
  }

  /**
   * Set extraction approval status (pending, approved, needs_review, rejected)
   * Faculty reviews the extracted syllabus and approves it for use
   */
  async setExtractionStatus(
    id: string,
    status: "pending" | "approved" | "needs_review" | "rejected",
    approvedBy?: string,
    notes?: string
  ): Promise<any> {
    const now = new Date().toISOString();
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base
       SET extraction_status = $2,
           extraction_approved_by = $3,
           extraction_approved_at = $4,
           extraction_notes = $5
       WHERE id = $1
       RETURNING *`,
      [
        id,
        status,
        status === "approved" ? approvedBy : null,
        status === "approved" ? now : null,
        notes || null,
      ]
    );
    return rows[0] || null;
  }

  /**
   * Store the structured chapters/sub topics extracted by AI
   * Called after AI extraction completes
   */
  async updateChaptersStructure(
    id: string,
    chaptersStructure: any,
    extractionStatus: string = "pending"
  ): Promise<any> {
    const { rows } = await this.pool.query(
      `UPDATE knowledge_base
       SET chapters_structure = $2,
           extraction_status = $3,
           extraction_requested_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, JSON.stringify(chaptersStructure), extractionStatus]
    );
    return rows[0] || null;
  }

  /**
   * Get extraction details for a KB item
   * Includes chapters, subtopics, extraction status, approval info
   */
  async getExtractionDetails(id: string): Promise<any> {
    const { rows } = await this.pool.query(
      `SELECT 
         id,
         title,
         file_name,
         file_type,
         workspace,
         chapters_structure,
         summary,
         extraction_status,
         extraction_approved_by,
         extraction_approved_at,
         extraction_requested_at,
         extraction_notes,
         is_primary_handout,
         uploaded_by,
         created_at
       FROM knowledge_base
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Get approved syllabus for a workspace
   * Only returns items with extraction_status = 'approved'
   */
  async getApprovedSyllabus(workspace: string): Promise<any[]> {
    const { rows } = await this.pool.query(
      `SELECT 
         id,
         title,
         file_type,
         file_name,
         chapters_structure,
         summary,
         extraction_status,
         is_primary_handout,
         extraction_approved_at
       FROM knowledge_base
       WHERE workspace = $1 
         AND extraction_status = 'approved'
       ORDER BY is_primary_handout DESC, extraction_approved_at DESC`,
      [workspace]
    );
    return rows;
  }

  /**
   * Get approved primary handout syllabus for a workspace
   * Returns the single primary handout if approved
   */
  async getApprovedPrimarySyllabus(workspace: string): Promise<any> {
    const { rows } = await this.pool.query(
      `SELECT 
         id,
         title,
         file_type,
         chapters_structure,
         summary
       FROM knowledge_base
       WHERE workspace = $1 
         AND is_primary_handout = true
         AND extraction_status = 'approved'
       LIMIT 1`,
      [workspace]
    );
    return rows[0] || null;
  }

  /**
   * Get all KB items awaiting faculty review
   * Helps faculty find items that need approval
   */
  async getPendingExtractions(workspace?: string): Promise<any[]> {
    let sql = `SELECT 
       id,
       title,
       file_name,
       file_type,
       extraction_status,
       extraction_requested_at,
       uploaded_by
     FROM knowledge_base
     WHERE extraction_status = 'needs_review' OR extraction_status = 'pending'`;
    const params: any[] = [];

    if (workspace) {
      sql += ` AND workspace = $1`;
      params.push(workspace);
    }

    sql += ` ORDER BY extraction_requested_at DESC, created_at DESC`;
    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  /**
   * Parse and extract chapters/subtopics from chapters_structure JSON
   * Returns a normalized tree structure for UI consumption
   */
  parseChaptersStructure(chaptersStructureJson: string | null): any {
    if (!chaptersStructureJson) return null;

    try {
      const data = typeof chaptersStructureJson === 'string' 
        ? JSON.parse(chaptersStructureJson)
        : chaptersStructureJson;

      const chapterList = Array.isArray(data)
        ? data
        : Array.isArray(data.chapters)
          ? data.chapters
          : [];

      return {
        courseName: data.courseName || "Unknown Course",
        chapters: chapterList.map((ch: any) => ({
          id: ch.id || ch.name?.toLowerCase().replace(/\s+/g, "-") || "unknown",
          name: ch.name || "Untitled Chapter",
          subtopics: (ch.subtopics || []).map((st: any) => ({
            id: st.id || st.name?.toLowerCase().replace(/\s+/g, "-") || "unknown",
            name: st.name || "Untitled Subtopic",
          })),
        })),
        extractionMetadata: data.extractionMetadata || {},
      };
    } catch (error) {
      this.logger.warn(`Failed to parse chapters structure: ${error}`);
      return null;
    }
  }

  /**
   * Validate that a chapter/subtopic combination is valid in extracted chapters
   * Used before generating quiz to ensure course content alignment
   */
  validateChapterSubtopic(
    chaptersStructureJson: string | null,
    chapterId: string,
    subtopicId?: string
  ): { valid: boolean; error?: string } {
    const chapters = this.parseChaptersStructure(chaptersStructureJson);
    if (!chapters) {
      return { valid: false, error: "No approved syllabus structure available" };
    }

    const chapter = chapters.chapters?.find((ch: any) => ch.id === chapterId);
    if (!chapter) {
      return { valid: false, error: `Chapter not found: ${chapterId}` };
    }

    if (subtopicId) {
      const subtopic = chapter.subtopics?.find((st: any) => st.id === subtopicId);
      if (!subtopic) {
        return { valid: false, error: `Subtopic not found in chapter: ${subtopicId}` };
      }
    }

    return { valid: true };
  }

  // ══════════════════════════════════════════════════════════════════
  // AI CHUNKS & SEARCH METHODS
  // ══════════════════════════════════════════════════════════════════

  // ...existing code...

  async searchChunks(query: string, workspace: string, limit = 5) {
    const keywords = query.split(' ').filter(w => w.length > 3).map(w => `%${w}%`);
    if (keywords.length === 0) return [];

    const whereClauses = keywords.map((_, i) => `c.content ILIKE $${i + 2}`);
    
    const sql = `
      SELECT c.content, k.title, k.file_type 
      FROM knowledge_base_chunks c
      JOIN knowledge_base k ON c.kb_id = k.id
      WHERE k.workspace = $1 
      AND (${whereClauses.join(' OR ')})
      LIMIT ${limit}
    `;
    
    try {
      const { rows } = await this.pool.query(sql, [workspace, ...keywords]);
      return rows;
    } catch (e) {
      this.logger.warn(`Search chunks error: ${e.message}`);
      return [];
    }
  }
}
