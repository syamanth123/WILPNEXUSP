export interface AssessmentSubject {
  workspace: string;
  file_count: number;
}

export interface AssessmentFile {
  id: string;
  title: string;
  file_type: string;
  file_name?: string;
  parse_status?: string;
  processing_status?: string;
  resource_type?: string;
  content_section?: string;
  created_at: string;
}

export interface AssessmentConfig {
  subject: string;
  chapter?: string;
  topic?: string;
  subtopic?: string;
  difficulty: string;
  questionCount: number;
  questionTypes: string[];
  sourceFileIds?: string[];
}

export interface GeneratedQuestion {
  question: string;
  options: string[];
  correctIndex: number; // 0-based index
  explanation: string;
  difficulty: string;
  type: string;
}

export interface AssessmentResponse {
  success: boolean;
  source: string; // expected: 'knowledge_base'
  attempt_id?: string | null;
  questions: GeneratedQuestion[];
  error?: string;
}

export interface CompleteAssessmentAttemptPayload {
  score: number;
  total_questions: number;
  percentage: number;
  recommendation_level: string;
  quiz_result_id?: string;
}

export interface GenerateFacultyAiQuizDraftPayload {
  subject: string;
  module?: string;
  topic?: string;
  subtopic?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  questionCount?: number;
  questionTypes?: string[];
  manualInput: string;
  useRag?: boolean;
  selectedFileIds?: string[];
}

export interface GenerateFacultyAiQuizDraftResponse {
  success: boolean;
  source: 'n8n' | 'internal' | 'fallback';
  questions: GeneratedQuestion[];
  validation?: {
    requested: number;
    generated: number;
    useRag: boolean;
  };
}

export type FacultyAssessmentStatus = 'draft' | 'published' | 'archived';

export interface ManualAssessmentOption {
  text: string;
}

export interface ManualAssessmentQuestion {
  question: string;
  options: ManualAssessmentOption[];
  correct_index: number;
  explanation?: string;
}

export interface FacultyAssessment {
  id: string;
  title: string;
  description: string;
  subject: string;
  module: string;
  topic: string;
  subtopic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  question_count: number;
  question_types: string[];
  time_limit_minutes: number;
  instructions: string;
  source_file_ids: string[];
  source_file_snapshot: Array<{
    id: string;
    title: string;
    file_type: string;
  }>;
  grounding_summary: {
    validated_at?: string;
    module?: string;
    topic?: string;
    subtopic?: string;
    module_match_count?: number;
    topic_match_count?: number;
    subtopic_match_count?: number;
  };
  generated_questions: GeneratedQuestion[];
  status: FacultyAssessmentStatus;
  created_by: string;
  created_by_role: string;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type PublishedFacultyAssessment = FacultyAssessment;

export interface PublishedFacultyAssessmentFilters {
  subject?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  module?: string;
  topic?: string;
  subtopic?: string;
  q?: string;
  sortBy?: 'latest' | 'difficulty' | 'question_count';
}

export interface CreateFacultyAssessmentPayload {
  title: string;
  description?: string;
  subject: string;
  module: string;
  topic: string;
  subtopic: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  questions: ManualAssessmentQuestion[];
  question_count?: number;
  question_types?: string[];
  time_limit_minutes: number;
  instructions?: string;
  source_file_ids?: string[];
  status?: FacultyAssessmentStatus;
}

export interface UpdateFacultyAssessmentPayload {
  title?: string;
  description?: string;
  subject?: string;
  module?: string;
  topic?: string;
  subtopic?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  questions?: ManualAssessmentQuestion[];
  question_count?: number;
  question_types?: string[];
  time_limit_minutes?: number;
  instructions?: string;
  source_file_ids?: string[];
}
