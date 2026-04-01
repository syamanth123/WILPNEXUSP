import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const FACULTY_ASSESSMENT_DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
export type FacultyAssessmentDifficulty = (typeof FACULTY_ASSESSMENT_DIFFICULTIES)[number];

export const FACULTY_ASSESSMENT_STATUSES = ['draft', 'published', 'archived'] as const;
export type FacultyAssessmentStatus = (typeof FACULTY_ASSESSMENT_STATUSES)[number];

export class ManualQuestionOptionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  @Transform(({ value }) => String(value || '').trim())
  text: string;
}

export class ManualQuestionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  @Transform(({ value }) => String(value || '').trim())
  question: string;

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => ManualQuestionOptionDto)
  options: ManualQuestionOptionDto[];

  @Type(() => Number)
  @IsInt()
  @Min(0)
  correct_index: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(({ value }) => String(value || '').trim())
  explanation?: string;
}

function normalizeStringArray(value: any): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item || '').trim())
      .filter((item) => item.length > 0);
  }

  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  return [];
}

export class CreateFacultyAssessmentDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @Transform(({ value }) => String(value || '').trim())
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(({ value }) => String(value || '').trim())
  description?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Transform(({ value }) => String(value || '').trim())
  subject: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  module: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  topic: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  subtopic: string;

  @IsOptional()
  @IsIn(FACULTY_ASSESSMENT_DIFFICULTIES)
  @Transform(({ value }) => {
    const normalized = String(value || 'Medium').trim();
    if (!normalized) return 'Medium';
    const first = normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase();
    return first;
  })
  difficulty?: FacultyAssessmentDifficulty;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ManualQuestionDto)
  questions: ManualQuestionDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  question_count?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => normalizeStringArray(value))
  question_types?: string[];

  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  time_limit_minutes: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(({ value }) => String(value || '').trim())
  instructions?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => normalizeStringArray(value))
  source_file_ids?: string[];

  @IsOptional()
  @IsIn(FACULTY_ASSESSMENT_STATUSES)
  status?: FacultyAssessmentStatus;
}
