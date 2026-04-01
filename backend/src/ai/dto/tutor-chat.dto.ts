
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

export class TutorMessageDto {
  @IsString()
  @IsIn(["user", "assistant", "system"])
  role: string;

  @IsString()
  @MinLength(1)
  content: string;
}

export class TutorChatDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TutorMessageDto)
  messages: TutorMessageDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId?: number;

  @IsOptional()
  @IsString()
  chapterId?: string;

  @IsOptional()
  @IsString()
  subtopicId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  selectedFileIds?: string[];

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsString()
  @IsIn(["general", "knowledge-base"])
  retrievalMode?: "general" | "knowledge-base";

  @IsOptional()
  @IsBoolean()
  searchInFiles?: boolean;

  @IsOptional()
  @IsBoolean()
  includeReferences?: boolean;

  @IsOptional()
  @IsBoolean()
  preferN8n?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  topK?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

