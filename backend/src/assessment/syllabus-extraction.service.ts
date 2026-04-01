import { Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service';
import Anthropic from '@anthropic-ai/sdk';

/**
 * Advanced Syllabus Extraction Service
 * Intelligently extracts syllabus structure, modules, topics, and learning objectives
 * from educational documents (PDFs, handouts, lecture notes, etc.)
 * 
 * Uses Claude's vision and document understanding capabilities for intelligent parsing
 */
@Injectable()
export class SyllabusExtractionService {
  private readonly logger = new Logger(SyllabusExtractionService.name);
  private client: Anthropic;

  constructor(private aiService: AiService) {
    this.client = new Anthropic();
  }

  /**
   * Extract syllabus structure from document content
   * Returns structured modules, topics, and learning objectives
   */
  async extractSyllabusStructure(
    documentContent: string,
    documentTitle: string,
    workspace: string
  ): Promise<SyllabusData> {
    try {
      this.logger.log(`Extracting syllabus from: ${documentTitle}`);

      // Advanced extraction prompt that structures the syllabus intelligently
      const extractionPrompt = `You are an expert educational curriculum analyst. 
      
Analyze this ${workspace} course document and extract its syllabus structure in a highly organized way.

DOCUMENT TITLE: ${documentTitle}
WORKSPACE: ${workspace}

---DOCUMENT CONTENT---
${documentContent.slice(0, 15000)} // Limit to first 15K chars for token efficiency
---END DOCUMENT---

Extract and structure as follows:

1. **Course Overview**
   - Course name
   - Course code (if available)
   - Credits/Duration
   - Prerequisites
   - Course description

2. **Learning Objectives** (Main course goals)
   - List 3-5 primary learning outcomes

3. **Modules Structure** (Major topic groupings)
   For each module:
   {
     "name": "Module name",
     "description": "Brief description",
     "topics": ["Topic 1", "Topic 2", ...],
     "learning_objectives": ["Objective 1", ...],
     "estimated_hours": null (if mentioned)
   }

4. **Topics Map** (Detailed topic listing)
   Map of ALL topics found, including:
   - Which module they belong to
   - Subtopics/key points
   - Learning outcomes tied to them

5. **Assessment Methods**
   - How is the course assessed?
   - Types of assignments/exams

6. **Resources & References**
   - Books, papers, online resources mentioned

7. **Difficulty Levels** (Suggest for each topic)
   - Categorize topics as: Foundational, Intermediate, Advanced

Return VALID JSON with the following structure (no markdown code blocks):
{
  "course_name": "string",
  "course_code": "string or null",
  "course_description": "string",
  "credits": "string or null",
  "prerequisites": ["string"],
  "learning_objectives": ["string"],
  "modules": [
    {
      "id": "module_1",
      "name": "string",
      "description": "string",
      "topics": ["string"],
      "learning_objectives": ["string"],
      "estimated_hours": null,
      "order": 1
    }
  ],
  "all_topics": [
    {
      "name": "string",
      "module_id": "module_1",
      "subtopics": ["string"],
      "learning_outcomes": ["string"],
      "difficulty": "Foundational" | "Intermediate" | "Advanced",
      "key_concepts": ["string"]
    }
  ],
  "assessment_methods": ["string"],
  "resources": {
    "books": ["string"],
    "papers": ["string"],
    "online_resources": ["string"]
  }
}`;

      // Call Claude API for extraction
      const message = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 4096,
        messages: [
          {
            role: 'user',
            content: extractionPrompt,
          },
        ],
      });

      // Parse the response
      const responseText =
        message.content[0].type === 'text' ? message.content[0].text : '';

      // Extract JSON from response (handle markdown code blocks)
      let jsonData: Record<string, any>;
      try {
        // Try direct parse first
        jsonData = JSON.parse(responseText);
      } catch {
        // Try extracting from markdown code block
        const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          jsonData = JSON.parse(jsonMatch[1]);
        } else {
          // Last resort: try to find the JSON object
          const objectMatch = responseText.match(/\{[\s\S]*\}/);
          if (objectMatch) {
            jsonData = JSON.parse(objectMatch[0]);
          } else {
            throw new Error('Could not extract JSON from response');
          }
        }
      }

      // Validate and structure the data
      const structuredData: SyllabusData = {
        course_name: jsonData.course_name || documentTitle,
        course_code: jsonData.course_code || null,
        course_description: jsonData.course_description || '',
        credits: jsonData.credits || null,
        prerequisites: jsonData.prerequisites || [],
        learning_objectives: jsonData.learning_objectives || [],
        modules: (jsonData.modules || []).map((m: any, idx: number) => ({
          id: m.id || `module_${idx + 1}`,
          name: m.name,
          description: m.description || '',
          topics: m.topics || [],
          learning_objectives: m.learning_objectives || [],
          estimated_hours: m.estimated_hours || null,
          order: m.order || idx + 1,
        })),
        all_topics: (jsonData.all_topics || []).map((t: any) => ({
          name: t.name,
          module_id: t.module_id || 'general',
          subtopics: t.subtopics || [],
          learning_outcomes: t.learning_outcomes || [],
          difficulty: t.difficulty || 'Intermediate',
          key_concepts: t.key_concepts || [],
        })),
        assessment_methods: jsonData.assessment_methods || [],
        resources: jsonData.resources || {
          books: [],
          papers: [],
          online_resources: [],
        },
        extraction_timestamp: new Date().toISOString(),
        source_document: documentTitle,
        workspace,
      };

      this.logger.log(
        `✓ Extracted syllabus: ${structuredData.modules.length} modules, ${structuredData.all_topics.length} topics`
      );

      return structuredData;
    } catch (error: any) {
      this.logger.error(`Syllabus extraction failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get flattened list of all topics for quick filtering
   */
  getTopicList(syllabusData: SyllabusData): string[] {
    const topics = new Set<string>();
    syllabusData.all_topics.forEach(t => topics.add(t.name));
    syllabusData.modules.forEach(m =>
      m.topics.forEach(t => topics.add(t))
    );
    return Array.from(topics).sort();
  }

  /**
   * Get topics filtered by difficulty level
   */
  getTopicsByDifficulty(
    syllabusData: SyllabusData,
    difficulty: 'Foundational' | 'Intermediate' | 'Advanced'
  ): string[] {
    return syllabusData.all_topics
      .filter(t => t.difficulty === difficulty)
      .map(t => t.name)
      .sort();
  }

  /**
   * Get topics for a specific module
   */
  getModuleTopics(
    syllabusData: SyllabusData,
    moduleId: string
  ): string[] {
    const module = syllabusData.modules.find(m => m.id === moduleId);
    if (!module) return [];
    return Array.from(new Set(module.topics)).sort();
  }

  /**
   * Generate learning path based on selected topics
   */
  generateLearningPath(
    syllabusData: SyllabusData,
    selectedTopics: string[]
  ): LearningPath {
    const relevantTopics = syllabusData.all_topics.filter(t =>
      selectedTopics.includes(t.name)
    );

    const byCourse = syllabusData.modules.map(m => {
      const moduleTopics = m.topics.filter(t => selectedTopics.includes(t));
      return {
        module: m.name,
        topics: moduleTopics,
        order: m.order,
      };
    }).filter(m => m.topics.length > 0);

    const byDifficulty = {
      foundational: relevantTopics
        .filter(t => t.difficulty === 'Foundational')
        .map(t => t.name),
      intermediate: relevantTopics
        .filter(t => t.difficulty === 'Intermediate')
        .map(t => t.name),
      advanced: relevantTopics
        .filter(t => t.difficulty === 'Advanced')
        .map(t => t.name),
    };

    return {
      selected_topics: selectedTopics,
      modules_involved: byCourse,
      difficulty_progression: byDifficulty,
      estimated_study_time: this.estimateStudyTime(byCourse),
      learning_objectives: relevantTopics
        .flatMap(t => t.learning_outcomes)
        .filter((v, i, a) => a.indexOf(v) === i),
    };
  }

  /**
   * Estimate study time based on selected modules
   */
  private estimateStudyTime(modules: any[]): number {
    let total = 0;
    modules.forEach(m => {
      // Estimate: ~1-2 hours per topic as baseline
      total += m.topics.length * 1.5;
    });
    return Math.ceil(total);
  }
}

/**
 * Syllabus data structure - complete course outline
 */
export interface SyllabusData {
  course_name: string;
  course_code: string | null;
  course_description: string;
  credits: string | null;
  prerequisites: string[];
  learning_objectives: string[];
  modules: ModuleInfo[];
  all_topics: TopicInfo[];
  assessment_methods: string[];
  resources: {
    books: string[];
    papers: string[];
    online_resources: string[];
  };
  extraction_timestamp: string;
  source_document: string;
  workspace: string;
}

export interface ModuleInfo {
  id: string;
  name: string;
  description: string;
  topics: string[];
  learning_objectives: string[];
  estimated_hours: number | null;
  order: number;
}

export interface TopicInfo {
  name: string;
  module_id: string;
  subtopics: string[];
  learning_outcomes: string[];
  difficulty: 'Foundational' | 'Intermediate' | 'Advanced';
  key_concepts: string[];
}

export interface LearningPath {
  selected_topics: string[];
  modules_involved: Array<{
    module: string;
    topics: string[];
    order: number;
  }>;
  difficulty_progression: {
    foundational: string[];
    intermediate: string[];
    advanced: string[];
  };
  estimated_study_time: number;
  learning_objectives: string[];
}
