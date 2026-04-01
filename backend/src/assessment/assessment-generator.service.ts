import { Injectable, Logger, Inject } from '@nestjs/common';
import { Pool } from 'pg';
import { AiService } from '../ai/ai.service';
import { N8nService } from '../n8n/n8n.service';

export interface AssessmentFilters {
    subjects: string[];
    workspaces: string[];
    files: { id: string; title: string; subject: string; chapters: string[]; parsed: boolean }[];
    chapters: { chapter: string; subtopics: string[] }[];
}

export interface GenerationConfig {
    selectedKbIds: string[];
    subject?: string;
    chapter?: string;
    subtopic?: string;
    difficulty: string;
    questionCount: number;
    questionTypes: string[]; // e.g., ['MCQ', 'short_answer']
    workspace: string;
}

@Injectable()
export class AssessmentGeneratorService {
    private readonly logger = new Logger(AssessmentGeneratorService.name);

    constructor(
        @Inject('PG_POOL') private readonly pool: Pool,
        private readonly aiService: AiService,
        private readonly n8nService: N8nService
    ) {}

    /**
     * Get available filters for the Assessment Builder
     */
    async getAvailableFilters(workspace: string): Promise<AssessmentFilters> {
        // 1. Get all subjects
        const subjectsRes = await this.pool.query(
            `SELECT DISTINCT subject FROM assessment_sessions WHERE subject IS NOT NULL`
        );
        const subjects = subjectsRes.rows.map(r => r.subject);

        // 2. Get files with parsed chapters
        const filesRes = await this.pool.query(
            `SELECT id, title, workspace, chapters, parse_status 
             FROM knowledge_base 
                         WHERE workspace = $1
                             AND (
                                 LOWER(COALESCE(processing_status, '')) IN ('indexed', 'processed')
                                 OR (
                                     COALESCE(processing_status, '') = ''
                                     AND parse_status IN ('completed', 'cached')
                                 )
                             )
             ORDER BY created_at DESC`,
             [workspace]
        );

        const files = filesRes.rows.map(row => {
            let chapters = [];
            try {
                // Determine if chapters is JSON string or raw text
                if (row.chapters && row.chapters.trim().startsWith('[')) {
                    chapters = JSON.parse(row.chapters);
                } else if (row.chapters) {
                    chapters = row.chapters.split('\n').filter(Boolean);
                }
            } catch (e) {
                chapters = [];
            }
            return {
                id: row.id,
                title: row.title,
                subject: row.workspace, // Or a dedicated subject column if available
                chapters,
                parsed: row.parse_status === 'completed'
            };
        });

        // 3. Aggregate all extracted chapters/subtopics across files
        const allChapters = new Map<string, Set<string>>();
        files.forEach(f => {
            f.chapters.forEach((c: string) => {
                // If chapter string is "Chapter 1: Intro - Overview", we might want to split subtopic
                // For now, simpler implementation: just list chapters as strings
                allChapters.set(c, new Set());
            });
        });

        // If we had subtopics stored, populate them here. 
        // Our ingestion service stored chapters as strings currently.

        return {
            subjects,
            workspaces: [workspace],
            files,
            chapters: Array.from(allChapters.keys()).map(c => ({ chapter: c, subtopics: [] }))
        };
    }

    /**
     * Generate quiz based on configuration
     */
    async generateQuiz(config: GenerationConfig) {
        this.logger.log(`Generating quiz for ${config.workspace} - Dif: ${config.difficulty}, Qs: ${config.questionCount}`);
        
        // 0. Use N8n Workflow if available
        if (process.env.N8N_ASSESSMENT_WEBHOOK) {
            try {
                this.logger.log('Delegating to N8N Assessment Workflow...');
                const n8n = await this.n8nService.generateAssessment({
                    subject: config.workspace,
                    topic: config.chapter || config.subtopic || 'General',
                    kbIds: config.selectedKbIds,
                    difficulty: config.difficulty,
                    questionCount: config.questionCount,
                    questionTypes: config.questionTypes
                });
                
                if (n8n && n8n.questions && Array.isArray(n8n.questions)) {
                    this.logger.log('Successfully generated assessment via N8n');
                    return { success: true, questions: n8n.questions, source: 'n8n' };
                } else {
                    this.logger.warn('N8N returned invalid response, falling back to internal generator');
                }
            } catch (e) {
                this.logger.error(`N8N Generation failed: ${e.message}, falling back to internal generator`);
            }
        }

        // 1. Retrieve Knowledge Chunks
        const chunks = await this.retrieveChunks(config);
        
        if (!chunks || chunks.length === 0) {
            this.logger.warn('No relevant content found for quiz generation');
            return { 
                success: false, 
                error: 'Insufficient content. Please select more documents or broaden your topic.' 
            };
        }

        // 2. Generate Prompt
        const prompt = this.buildPrompt(chunks, config);
        
        // 3. Call AI
        try {
            const responseText = await this.aiService.chat({
                messages: [{ role: 'user', content: prompt }]
            });

            // 4. Parse JSON Response
            const questions = this.parseAiResponse(responseText);
            
            // 5. Save Session (Optional, can be done by controller)
            await this.saveSession(config, questions);

            return { success: true, questions, source: 'internal_ai' };
        } catch (error) {
            this.logger.error(`AI Generation failed: ${error.message}`);
            return { success: false, error: 'Failed to generate questions. Please try again.' };
        }
    }

    private async retrieveChunks(config: GenerationConfig): Promise<string[]> {
        const { selectedKbIds, chapter, subtopic } = config;
        
        // OPTIMIZATION: Retrieve a random sample of chunks rather than all chunks
        // to fit within context window while covering diverse parts of the selected files.
        // If chapter/subtopic filtering is possible via metadata, prioritize those.
        
        let query = `
                        SELECT kbc.content, kbc.metadata 
                        FROM knowledge_base_chunks kbc
                        JOIN knowledge_base kb ON kb.id = kbc.kb_id
                        WHERE kbc.kb_id = ANY($1)
                            AND (
                                LOWER(COALESCE(kb.processing_status, '')) IN ('indexed', 'processed')
                                OR (
                                    COALESCE(kb.processing_status, '') = ''
                                    AND kb.parse_status IN ('completed', 'cached')
                                )
                            )
        `;
        const params: any[] = [selectedKbIds];

        if (chapter) {
             // Simple contains check for metadata (JSONB)
               query += ` AND kbc.metadata::text ILIKE $${params.length + 1}`;
             params.push(`%${chapter}%`);
        }

        // Limit to 20 random chunks to stay within token limits (~10k tokens max)
        query += ` ORDER BY RANDOM() LIMIT 20`;

        try {
            const res = await this.pool.query(query, params);
            return res.rows.map(r => r.content);
        } catch (e) {
            this.logger.error(`Error retrieving chunks: ${e.message}`);
            return [];
        }
    }

    private buildPrompt(chunks: string[], config: GenerationConfig): string {
        const context = chunks.join('\n\n---\n\n');
        
        return `
            You are an expert examiner for the '${config.workspace}' workspace.
            Based ONLY on the provided context, generate an assessment.

            Configuration:
            - Difficulty: ${config.difficulty}
            - Number of Questions: ${config.questionCount}
            - Question Types: ${config.questionTypes?.join(', ') || 'Multiple Choice'}
            - Topic: ${config.subtopic || config.chapter || 'General'}

            Context:
            ${context}

            Requirements:
            1. Generate exactly ${config.questionCount} questions.
            2. For 'MCQ', provide 4 options and the correct index (0-3).
            3. For 'short_answer', provide a sample correct answer.
            4. Ensure questions are academically rigorous and directly supported by the text.
            5. Output STRICT JSON format.

            Output JSON Format:
            {
                "questions": [
                    {
                        "type": "MCQ", 
                        "question": "...", 
                        "options": ["A", "B", "C", "D"], 
                        "correctIndex": 0, 
                        "explanation": "..." 
                    },
                    {
                        "type": "short_answer",
                        "question": "...",
                        "answer": "..."
                    }
                ]
            }
        `;
    }

    private parseAiResponse(text: string): any[] {
        try {
            const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
            const json = JSON.parse(cleanText);
            return json.questions || [];
        } catch (e) {
            this.logger.error('Failed to parse AI response', e);
            return [];
        }
    }

    private async saveSession(config: GenerationConfig, questions: any[]) {
        try {
            await this.pool.query(
                `INSERT INTO assessment_sessions (subject, topic, config, questions) VALUES ($1, $2, $3, $4)`,
                [
                    config.workspace, 
                    config.subtopic || config.chapter || 'General', 
                    JSON.stringify(config), 
                    JSON.stringify(questions)
                ]
            );
        } catch (e) {
            this.logger.warn('Failed to save assessment session analytics');
        }
    }
}
