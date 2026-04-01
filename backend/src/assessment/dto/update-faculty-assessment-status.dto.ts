import { IsIn } from 'class-validator';
import { FACULTY_ASSESSMENT_STATUSES } from './create-faculty-assessment.dto';

export class UpdateFacultyAssessmentStatusDto {
  @IsIn(FACULTY_ASSESSMENT_STATUSES)
  status: 'draft' | 'published' | 'archived';
}
