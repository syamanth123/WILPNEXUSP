import { IsString, IsOptional, IsIn, IsEmail } from 'class-validator';

export class CreateDoubtDto {
  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsString()
  subject: string;

  @IsOptional()
  @IsString()
  topic?: string;

  @IsIn(['Concept', 'Assignment', 'Exam'])
  category: 'Concept' | 'Assignment' | 'Exam';

  // Logged-in user email (users.email)
  @IsEmail()
  authorEmail: string;
}
