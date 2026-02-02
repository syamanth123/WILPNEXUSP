import { IsEmail, IsString } from 'class-validator';

export class CreateResponseDto {
  @IsString()
  content: string;

  @IsEmail()
  responserEmail: string;
}
