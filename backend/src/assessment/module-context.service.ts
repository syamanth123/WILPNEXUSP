import { Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { Inject, Optional } from '@nestjs/common';

/**
 * Module Context Service
 * Handles strict content filtering for assessment generation
 * Ensures questions only come from selected knowledge base items and modules
 */
@Injectable()
export class ModuleContextService {
  private readonly logger = new Logger('ModuleContextService');
  private contextCache = new Map<string, { data: string; expiry: number }>();
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    @Optional() @Inject('PG_POOL') private pool?: Pool
  ) {}

  /**
   * Extract strict context from selected KB items and modules
   * Returns ONLY content that's within the selected scope
   * 🎥 Prioritizes video transcripts for video files
   */
  async getStrictModuleContext(
    workspace: string,
    selectedKbIds: string[],
    selectedModule?: string,
    selectedTopics?: string[],
    maxLength: number = 50000
  ): Promise<{
    content: string;
    modules: any[];
    topics: string[];
    sourceFiles: string[];
  }> {
    if (!this.pool || selectedKbIds.length === 0) {
      return {
        content: '',
        modules: [],
        topics: selectedTopics || [],
        sourceFiles: [],
      };
    }

    try {
      // Build cache key
      const cacheKey = `strict_context_${selectedKbIds.join('_')}_${selectedModule || 'all'}_${workspace}`;
      const cached = this.contextCache.get(cacheKey);
      if (cached && cached.expiry > Date.now()) {
        this.logger.log(`Cache hit for module context: ${cacheKey}`);
        return JSON.parse(cached.data);
      }

      // Load selected knowledge base items with full parsed content AND transcripts
      const placeholders = selectedKbIds.map((_, i) => `$${i + 1}`).join(',');
      const sql = `
        SELECT 
          id, 
          title, 
          file_type, 
          parsed_content, 
          chapters,
          syllabus_modules,
          transcript
        FROM knowledge_base 
        WHERE 
          id IN (${placeholders}) 
          AND LOWER(workspace) = LOWER($${selectedKbIds.length + 1})
          AND (
            LOWER(COALESCE(processing_status, '')) IN ('indexed', 'processed')
            OR (
              COALESCE(processing_status, '') = ''
              AND parse_status IN ('completed', 'cached')
            )
          )
        ORDER BY created_at DESC
      `;

      const params = [...selectedKbIds, workspace];
      const { rows } = await this.pool.query(sql, params);

      if (rows.length === 0) {
        return {
          content: '',
          modules: [],
          topics: selectedTopics || [],
          sourceFiles: [],
        };
      }

      // Extract modules and topics from selected items
      const allModules: any[] = [];
      const allTopics = new Set<string>();
      const sourceFiles: string[] = [];
      let contextContent = '';

      for (const row of rows) {
        sourceFiles.push(row.title);

        // Add document header with source
        contextContent += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
        contextContent += `📚 SOURCE: ${row.title} (${row.file_type})\n`;
        contextContent += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

        // 🎥 For videos: Prioritize transcript over parsed_content
        let primaryContent = '';
        if (row.file_type === 'video' && row.transcript) {
          primaryContent = String(row.transcript).slice(0, 20000);
          contextContent += `🎥 VIDEO TRANSCRIPT (Primary Source):\n${primaryContent}\n\n`;
          this.logger.log(`[VIDEO] Using transcript for ${row.title} (${primaryContent.length} chars)`);
        } else if (row.parsed_content) {
          // For non-video files: Use parsed content
          primaryContent = String(row.parsed_content).slice(0, 15000);
          contextContent += `CONTENT:\n${primaryContent}\n\n`;
        }

        // Extract and add modules/topics
        if (row.syllabus_modules) {
          try {
            const modulesData =
              typeof row.syllabus_modules === 'string'
                ? JSON.parse(row.syllabus_modules)
                : row.syllabus_modules;

            if (modulesData?.modules && Array.isArray(modulesData.modules)) {
              for (const mod of modulesData.modules) {
                allModules.push({
                  name: mod.name,
                  source: row.title,
                  sourceType: row.file_type,
                  topics: mod.topics || [],
                });

                // Add topics to available set
                if (Array.isArray(mod.topics)) {
                  mod.topics.forEach((t: string) => allTopics.add(t));
                }

                // Filter by selected module if specified
                if (!selectedModule || mod.name === selectedModule) {
                  contextContent += `\n📑 MODULE: ${mod.name}`;
                  if (row.file_type === 'video') {
                    contextContent += ` [from ${row.title} video]`;
                  }
                  contextContent += `\n`;
                  if (Array.isArray(mod.topics)) {
                    contextContent += `Topics: ${mod.topics.join(', ')}\n`;
                  }
                }
              }
            }
          } catch (e) {
            this.logger.warn(`Failed to parse syllabus_modules for ${row.title}:`, e);
          }
        }

        // Add chapters if available
        if (row.chapters) {
          const chapters = String(row.chapters).slice(0, 3000);
          contextContent += `\n📋 CHAPTERS/SECTIONS:\n${chapters}\n`;
        }

        // 🎥 For videos: Include additional transcript metadata if not already added
        if (row.file_type === 'video' && row.transcript && !contextContent.includes('VIDEO TRANSCRIPT')) {
          const transcript = String(row.transcript).slice(0, 8000);
          contextContent += `\n🎥 VIDEO LECTURE:\n${transcript}\n`;
        }
      }

      // Filter topics if selected topics are specified
      const resultTopics = selectedTopics && selectedTopics.length > 0
        ? selectedTopics.filter(t => allTopics.has(t))
        : Array.from(allTopics);

      // Truncate content to max length
      const finalContent = contextContent.slice(0, maxLength);

      const result = {
        content: finalContent,
        modules: allModules,
        topics: resultTopics,
        sourceFiles,
      };

      // Cache the result
      this.contextCache.set(cacheKey, {
        data: JSON.stringify(result),
        expiry: Date.now() + this.CACHE_TTL_MS,
      });

      return result;
    } catch (error: any) {
      this.logger.error('Error getting strict module context:', error);
      return {
        content: '',
        modules: [],
        topics: selectedTopics || [],
        sourceFiles: [],
      };
    }
  }

  /**
   * Validate that a generated question belongs to selected topics
   */
  validateQuestionTopic(
    questionTopic: string,
    selectedTopics: string[]
  ): boolean {
    if (!selectedTopics || selectedTopics.length === 0) {
      return true;
    }

    const qTopic = String(questionTopic || '').toLowerCase().trim();
    return selectedTopics.some(
      (t) =>
        qTopic.includes(t.toLowerCase()) || t.toLowerCase().includes(qTopic)
    );
  }

  /**
   * Clear cache for fresh data
   */
  clearCache(): void {
    this.contextCache.clear();
    this.logger.log('Module context cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): Record<string, any> {
    return {
      cacheSize: this.contextCache.size,
      cacheHitsEstimate: 0, // Could be tracked if needed
    };
  }
}
