import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';

export const KB_CONTENT_SECTIONS = ['HANDOUT', 'RESOURCE'] as const;
export type KbContentSection = (typeof KB_CONTENT_SECTIONS)[number];

export const KB_RESOURCE_TYPES = [
  'HANDOUT',
  'RESOURCE',
  'VIDEO',
  'VIDEO_TRANSCRIPT',
  'PPT',
  'TRANSCRIPT',
  'NOTES',
  'OTHER',
] as const;
export type KbResourceType = (typeof KB_RESOURCE_TYPES)[number];

export class CreateKbDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  workspace?: string;

  @IsString()
  @IsOptional()
  uploaded_by?: string;

  @IsOptional()
  @IsIn(KB_CONTENT_SECTIONS)
  content_section?: KbContentSection;

  @IsOptional()
  @IsIn(KB_RESOURCE_TYPES)
  resource_type?: KbResourceType;

  @IsString()
  @IsOptional()
  chapter_id?: string;

  @IsString()
  @IsOptional()
  topic_id?: string;

  @IsString()
  @IsOptional()
  subtopic_id?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  linked_module_ids?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  linked_topic_ids?: string[];
}
