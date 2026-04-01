import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListNotificationsDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => String(value || 'student').trim().toLowerCase())
  role?: string = 'student';

  @IsOptional()
  @IsString()
  @MaxLength(254)
  @Transform(({ value }) => String(value || '').trim().toLowerCase())
  user_id?: string;

  @IsOptional()
  @Transform(({ value }) => Number(value ?? 20))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateNotificationDto {
  @IsOptional()
  @IsString()
  user_id?: string;

  @IsString()
  @MaxLength(32)
  @Transform(({ value }) => String(value || 'student').trim().toLowerCase())
  user_role!: string;

  @IsString()
  @MaxLength(180)
  @Transform(({ value }) => String(value || '').trim())
  title!: string;

  @IsString()
  @MaxLength(2000)
  @Transform(({ value }) => String(value || '').trim())
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }) => String(value || 'info').trim().toLowerCase())
  type?: string;

  @IsOptional()
  @IsString()
  related_doubt_id?: string | null;
}

export class MarkAllNotificationsReadDto {
  @IsString()
  @MaxLength(32)
  @Transform(({ value }) => String(value || 'student').trim().toLowerCase())
  user_role!: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  @Transform(({ value }) => String(value || '').trim().toLowerCase())
  user_id?: string;
}
