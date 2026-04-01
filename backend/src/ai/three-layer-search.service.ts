import { Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { Inject, Optional } from '@nestjs/common';

export interface SearchLayer1 {
  id: string;
  title: string;
  type: string;
  workspace: string;
  chapters?: string[];
}

export interface SearchLayer2 {
  name: string;
  topicCount: number;
  topics: string[];
  sourceFileIds: string[];
}

export interface SearchLayer3 {
  topic: string;
  evidence: string[]; // Snippets from KB showing this topic
  moduleNames: string[];
  relevanceScore: number;
}

export interface ThreeLayerSearchResult {
  layer1: SearchLayer1[]; // KB files matching workspace
  layer2: SearchLayer2[]; // Modules extracted from selected files
  layer3Map: Record<string, SearchLayer3>; // Topics with evidence
}

@Injectable()
export class ThreeLayerSearchService {
  private readonly logger = new Logger('ThreeLayerSearchService');
  private layer2Cache: Map<string, SearchLayer2[]> = new Map();
  private readonly CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

  constructor(@Optional() @Inject('PG_POOL') private pool?: Pool) {}

  /**
   * LAYER 1: Get Knowledge Base items for a workspace
   * Implements: File-level filtering with metadata
   */
  async getLayer1(workspace: string): Promise<SearchLayer1[]> {
    if (!this.pool) return [];

    try {
      const result = await this.pool.query(
        `SELECT 
          id, title, type, workspace, chapters
        FROM knowledge_base
        WHERE workspace = $1
          AND parse_status = 'completed'
        ORDER BY created_at DESC`,
        [workspace]
      );

      return result.rows.map(row => ({
        id: row.id,
        title: row.title,
        type: row.type,
        workspace: row.workspace,
        chapters: row.chapters || [],
      }));
    } catch (error) {
      this.logger.error('Layer1 search failed:', error);
      return [];
    }
  }

  /**
   * LAYER 2: Extract and aggregate modules from selected KB files
   * Implements: Module-level aggregation and deduplication
   */
  async getLayer2(kbIds: string[]): Promise<SearchLayer2[]> {
    if (!kbIds.length) return [];

    // Check cache
    const cacheKey = `layer2:${kbIds.sort().join(',')}`;
    const cached = this.layer2Cache.get(cacheKey);
    if (cached && cached.length > 0) {
      return cached;
    }

    if (!this.pool) return [];

    try {
      const result = await this.pool.query(
        `SELECT 
          id,
          syllabus_modules
        FROM knowledge_base
        WHERE id = ANY($1)
          AND syllabus_modules IS NOT NULL`,
        [kbIds]
      );

      const moduleMap = new Map<string, { topics: Set<string>; sourceFileIds: Set<string> }>();

      // Aggregate modules from all selected KB items
      for (const row of result.rows) {
        const syllabus = row.syllabus_modules;
        if (syllabus?.modules) {
          for (const mod of syllabus.modules) {
            if (!moduleMap.has(mod.name)) {
              moduleMap.set(mod.name, {
                topics: new Set(),
                sourceFileIds: new Set(),
              });
            }
            const modData = moduleMap.get(mod.name)!;
            (mod.topics || []).forEach(topic => modData.topics.add(topic));
            modData.sourceFileIds.add(row.id);
          }
        }
      }

      // Convert to array
      const layer2: SearchLayer2[] = Array.from(moduleMap.entries()).map(
        ([name, data]) => ({
          name,
          topicCount: data.topics.size,
          topics: Array.from(data.topics).sort(),
          sourceFileIds: Array.from(data.sourceFileIds),
        })
      );

      // Sort by topic count (most topics first)
      layer2.sort((a, b) => b.topicCount - a.topicCount);

      // Cache result
      this.layer2Cache.set(cacheKey, layer2);

      return layer2;
    } catch (error) {
      this.logger.error('Layer2 search failed:', error);
      return [];
    }
  }

  /**
   * LAYER 3: Extract evidence and context for specific topics
   * Implements: Topic-level content extraction with relevance scoring
   */
  async getLayer3(
    kbIds: string[],
    topics: string[]
  ): Promise<Record<string, SearchLayer3>> {
    if (!kbIds.length || !topics.length) return {};

    if (!this.pool) return {};

    try {
      // Fetch parsed content for all KB items
      const result = await this.pool.query(
        `SELECT 
          id,
          title,
          parsed_content,
          syllabus_modules
        FROM knowledge_base
        WHERE id = ANY($1)`,
        [kbIds]
      );

      const topicMap: Record<string, SearchLayer3> = {};

      for (const row of result.rows) {
        const content = row.parsed_content || '';
        const syllabus = row.syllabus_modules;

        // Extract module names this KB item belongs to
        const moduleNames: string[] = [];
        if (syllabus?.modules) {
          for (const mod of syllabus.modules) {
            if (mod.topics?.some((t: string) => topics.includes(t))) {
              moduleNames.push(mod.name);
            }
          }
        }

        // For each topic, extract evidence from content
        for (const topic of topics) {
          if (!topicMap[topic]) {
            topicMap[topic] = {
              topic,
              evidence: [],
              moduleNames: [],
              relevanceScore: 0,
            };
          }

          // Try to find evidence in content (case-insensitive)
          const topicRegex = new RegExp(
            `(.{0,100}${topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.{0,100})`,
            'gi'
          );
          const matches = content.match(topicRegex) || [];

          topicMap[topic].evidence.push(...matches.slice(0, 2)); // Keep top 2 matches
          topicMap[topic].moduleNames.push(...moduleNames);

          // Calculate relevance score based on frequency and source diversity
          topicMap[topic].relevanceScore = Math.min(
            100,
            (matches.length * 25 + moduleNames.length * 20) / 10
          );
        }
      }

      // Post-process: deduplicate evidence, normalize scores
      for (const topic in topicMap) {
        topicMap[topic].evidence = [...new Set(topicMap[topic].evidence)];
        topicMap[topic].moduleNames = [...new Set(topicMap[topic].moduleNames)];
        topicMap[topic].relevanceScore = Math.round(topicMap[topic].relevanceScore);
      }

      return topicMap;
    } catch (error) {
      this.logger.error('Layer3 search failed:', error);
      return {};
    }
  }

  /**
   * Complete three-layer search in parallel
   * Returns integrated result with all layers
   */
  async completeSearch(
    workspace: string,
    kbIds: string[],
    selectedModule?: string,
    topics?: string[]
  ): Promise<ThreeLayerSearchResult> {
    // Parallel execution of Layer 1 & 2
    const [layer1, layer2] = await Promise.all([
      this.getLayer1(workspace),
      this.getLayer2(kbIds),
    ]);

    // Get Layer 3 (Layer 3 depends on Layer 2)
    const topicsToSearch =
      topics && topics.length > 0
        ? topics
        : selectedModule
          ? layer2.find(m => m.name === selectedModule)?.topics || []
          : layer2.flatMap(m => m.topics);

    const layer3Map = await this.getLayer3(kbIds, topicsToSearch);

    return {
      layer1,
      layer2: layer2.filter(
        m => !selectedModule || m.name === selectedModule
      ),
      layer3Map,
    };
  }

  /**
   * Get context for quiz generation from three-layer search
   * Assembles KB content relevant to selected topics
   */
  async getQuizContext(
    kbIds: string[],
    topics: string[],
    maxContextLength: number = 8000
  ): Promise<string> {
    if (!kbIds.length || !topics.length) return '';

    if (!this.pool) return '';

    try {
      const result = await this.pool.query(
        `SELECT parsed_content FROM knowledge_base WHERE id = ANY($1)`,
        [kbIds]
      );

      let context = '';

      // Assemble context for each topic
      for (const topic of topics) {
        const topicContent = this.extractTopicContext(
          result.rows.map(r => r.parsed_content || '').join('\n'),
          topic,
          1000 // Max 1000 chars per topic
        );

        if (topicContent) {
          context += `\n### ${topic}\n${topicContent}`;
        }

        if (context.length > maxContextLength) {
          // Truncate if too long
          context = context.substring(0, maxContextLength);
          context += '\n... [content truncated for length]';
          break;
        }
      }

      return context;
    } catch (error) {
      this.logger.error('Get quiz context failed:', error);
      return '';
    }
  }

  /**
   * Extract relevant context for a specific topic from KB content
   */
  private extractTopicContext(content: string, topic: string, maxLength: number): string {
    const topicRegex = new RegExp(
      `(.{0,${maxLength}}${topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.{0,${maxLength}})`,
      'gi'
    );

    const matches = content.match(topicRegex) || [];
    const topicContent = matches.slice(0, 2).join('\n');

    return topicContent.substring(0, maxLength);
  }

  /**
   * Clear cached search results
   */
  clearCache(): void {
    this.layer2Cache.clear();
  }

  /**
   * Get statistics about search service
   */
  getStats() {
    return {
      layer2CacheEntries: this.layer2Cache.size,
      cacheSize: Array.from(this.layer2Cache.values()).reduce(
        (sum, layers) => sum + JSON.stringify(layers).length,
        0
      ),
    };
  }
}
