import { Injectable, Logger, Inject } from '@nestjs/common';
import { Pool } from 'pg';
import { SyllabusData } from './syllabus-extraction.service';

/**
 * AI Memory Service
 * Stores syllabus data, topics mapping, and learning context for AI reference
 * Acts as a persistent knowledge layer for intelligent assessment generation
 */
@Injectable()
export class AiMemoryService {
  private readonly logger = new Logger(AiMemoryService.name);

  constructor(@Inject('PG_POOL') private pool: Pool) {}

  /**
   * Initialize AI memory storage tables
   */
  async onModuleInit() {
    try {
      // Create AI memory tables
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS ai_memory (
          id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
          workspace VARCHAR(255) NOT NULL,
          memory_type VARCHAR(100) NOT NULL,  -- 'syllabus', 'topic_map', 'learner_profile', etc.
          reference_id VARCHAR(255),           -- KB item ID or student ID
          key VARCHAR(500) NOT NULL,
          value JSONB NOT NULL,
          embedding_status VARCHAR(50) DEFAULT 'pending', -- for vector DB integration
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(workspace, memory_type, reference_id, key)
        )
      `);

      // Create index for fast lookups
      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ai_memory_workspace_type 
        ON ai_memory(workspace, memory_type, reference_id)
      `);

      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ai_memory_updated 
        ON ai_memory(updated_at DESC)
      `);

      this.logger.log('✓ AI Memory tables initialized');
    } catch (error) {
      this.logger.error('Failed to initialize AI memory tables:', error);
    }
  }

  /**
   * Store syllabus data in AI memory
   * This becomes the foundation for intelligent topic-based assessment
   */
  async storeSyllabusInMemory(
    workspace: string,
    kbItemId: string,
    syllabusData: SyllabusData
  ): Promise<void> {
    try {
      // Store main syllabus structure
      await this.pool.query(
        `INSERT INTO ai_memory (workspace, memory_type, reference_id, key, value)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (workspace, memory_type, reference_id, key) 
         DO UPDATE SET value = $5, updated_at = CURRENT_TIMESTAMP`,
        [
          workspace,
          'syllabus',
          kbItemId,
          'course_structure',
          JSON.stringify({
            course_name: syllabusData.course_name,
            course_code: syllabusData.course_code,
            course_description: syllabusData.course_description,
            learning_objectives: syllabusData.learning_objectives,
            modules: syllabusData.modules,
            prerequisites: syllabusData.prerequisites,
          }),
        ]
      );

      // Store topic map (flattened for quick access)
      const topicMap = this.buildTopicMap(syllabusData);
      await this.pool.query(
        `INSERT INTO ai_memory (workspace, memory_type, reference_id, key, value)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (workspace, memory_type, reference_id, key) 
         DO UPDATE SET value = $5, updated_at = CURRENT_TIMESTAMP`,
        [
          workspace,
          'topic_map',
          kbItemId,
          'all_topics',
          JSON.stringify(topicMap),
        ]
      );

      // Store difficulty-indexed topics for quick filtering
      const difficultyMap = this.buildDifficultyMap(syllabusData);
      await this.pool.query(
        `INSERT INTO ai_memory (workspace, memory_type, reference_id, key, value)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (workspace, memory_type, reference_id, key) 
         DO UPDATE SET value = $5, updated_at = CURRENT_TIMESTAMP`,
        [
          workspace,
          'difficulty_index',
          kbItemId,
          'topics_by_difficulty',
          JSON.stringify(difficultyMap),
        ]
      );

      this.logger.log(
        `✓ Stored syllabus in AI memory: ${syllabusData.modules.length} modules, ${syllabusData.all_topics.length} topics`
      );
    } catch (error) {
      this.logger.error('Failed to store syllabus in AI memory:', error);
      throw error;
    }
  }

  /**
   * Retrieve syllabus from AI memory
   */
  async getSyllabusFromMemory(
    workspace: string,
    kbItemId: string
  ): Promise<SyllabusData | null> {
    try {
      const { rows } = await this.pool.query(
        `SELECT value FROM ai_memory 
         WHERE workspace = $1 AND memory_type = $2 AND reference_id = $3 AND key = $4`,
        [workspace, 'syllabus', kbItemId, 'course_structure']
      );

      if (rows.length === 0) return null;

      const courseStructure = rows[0].value;

      // Get topics
      const topicsResult = await this.pool.query(
        `SELECT value FROM ai_memory 
         WHERE workspace = $1 AND memory_type = $2 AND reference_id = $3 AND key = $4`,
        [workspace, 'topic_map', kbItemId, 'all_topics']
      );

      const all_topics = topicsResult.rows[0]?.value || [];

      return {
        ...courseStructure,
        all_topics,
        workspace,
        extraction_timestamp: new Date().toISOString(),
        source_document: '',
        assessment_methods: courseStructure.assessment_methods || [],
        resources: courseStructure.resources || {
          books: [],
          papers: [],
          online_resources: [],
        },
      };
    } catch (error) {
      this.logger.error('Failed to retrieve syllabus from AI memory:', error);
      return null;
    }
  }

  /**
   * Get all topics for a knowledge base item
   */
  async getTopicsForKBItem(
    workspace: string,
    kbItemId: string
  ): Promise<string[]> {
    try {
      const { rows } = await this.pool.query(
        `SELECT value FROM ai_memory 
         WHERE workspace = $1 AND memory_type = $2 AND reference_id = $3 AND key = $4`,
        [workspace, 'topic_map', kbItemId, 'all_topics']
      );

      if (rows.length === 0) return [];

      const topicMap = rows[0].value;
      return topicMap.map((t: any) => t.name || t) || [];
    } catch (error) {
      this.logger.error('Failed to get topics from AI memory:', error);
      return [];
    }
  }

  /**
   * Get topics filtered by difficulty
   */
  async getTopicsByDifficulty(
    workspace: string,
    kbItemId: string,
    difficulty: 'Foundational' | 'Intermediate' | 'Advanced'
  ): Promise<string[]> {
    try {
      const { rows } = await this.pool.query(
        `SELECT value FROM ai_memory 
         WHERE workspace = $1 AND memory_type = $2 AND reference_id = $3 AND key = $4`,
        [workspace, 'difficulty_index', kbItemId, 'topics_by_difficulty']
      );

      if (rows.length === 0) return [];

      const difficultyMap = rows[0].value;
      return difficultyMap[difficulty.toLowerCase()] || [];
    } catch (error) {
      this.logger.error('Failed to get topics by difficulty:', error);
      return [];
    }
  }

  /**
   * Store learner profile (aggregated knowledge about student)
   */
  async storeLearnerProfile(
    workspace: string,
    studentId: string,
    profileData: any
  ): Promise<void> {
    try {
      await this.pool.query(
        `INSERT INTO ai_memory (workspace, memory_type, reference_id, key, value)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (workspace, memory_type, reference_id, key) 
         DO UPDATE SET value = $5, updated_at = CURRENT_TIMESTAMP`,
        [
          workspace,
          'learner_profile',
          studentId,
          'knowledge_gaps',
          JSON.stringify(profileData),
        ]
      );

      this.logger.log(`✓ Stored learner profile for student: ${studentId}`);
    } catch (error) {
      this.logger.error('Failed to store learner profile:', error);
    }
  }

  /**
   * Private helpers to build indexed structures
   */
  private buildTopicMap(syllabusData: SyllabusData) {
    const seen = new Set<string>();
    const topicMap: any[] = [];

    syllabusData.all_topics.forEach(topic => {
      if (!seen.has(topic.name)) {
        topicMap.push({
          name: topic.name,
          module_id: topic.module_id,
          difficulty: topic.difficulty,
          key_concepts: topic.key_concepts,
        });
        seen.add(topic.name);
      }
    });

    return topicMap;
  }

  private buildDifficultyMap(syllabusData: SyllabusData) {
    const map = {
      foundational: [] as string[],
      intermediate: [] as string[],
      advanced: [] as string[],
    };

    syllabusData.all_topics.forEach(topic => {
      const key = topic.difficulty.toLowerCase() as keyof typeof map;
      if (!map[key].includes(topic.name)) {
        map[key].push(topic.name);
      }
    });

    return map;
  }
}
