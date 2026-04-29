import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExamVisibility } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * DTO for `POST /exams/user-custom`. Validated at the request boundary so
 * the service can trust its inputs (lengths, UUID format, visibility enum,
 * etc.). Previously the controller accepted an inline-typed object and
 * pushed validation deep into the service.
 */
export class CreateUserCustomExamDto {
  @ApiProperty({ minLength: 1, maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({
    description: 'Question UUIDs. Min 1, max 200 per exam.',
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  questionIds: string[];

  /** Time limit in minutes — 1..480 (8h). Null/omitted = open-ended. */
  @ApiPropertyOptional({ minimum: 1, maximum: 480, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(480)
  timeLimitMins?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  revealAnswersAfterSubmit?: boolean;

  @ApiPropertyOptional({ enum: ExamVisibility, default: 'PRIVATE' })
  @IsOptional()
  @IsEnum(ExamVisibility)
  visibility?: ExamVisibility;
}
