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
import {
  FACULTY_ASSESSMENT_DIFFICULTIES,
  ManualQuestionDto,
} from './create-faculty-assessment.dto';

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

export class UpdateFacultyAssessmentDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @Transform(({ value }) => String(value || '').trim())
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(({ value }) => String(value || '').trim())
  description?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Transform(({ value }) => String(value || '').trim())
  subject?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  module?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  topic?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  subtopic?: string;

  @IsOptional()
  @IsIn(FACULTY_ASSESSMENT_DIFFICULTIES)
  @Transform(({ value }) => {
    const normalized = String(value || '').trim();
    if (!normalized) return undefined;
    return normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase();
  })
  difficulty?: 'Easy' | 'Medium' | 'Hard';

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ManualQuestionDto)
  questions?: ManualQuestionDto[];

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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(240)
  time_limit_minutes?: number;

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
}
