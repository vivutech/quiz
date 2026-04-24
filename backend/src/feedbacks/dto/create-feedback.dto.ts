import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Các loại phản hồi được chấp nhận. */
export const FEEDBACK_TYPES = ['general', 'bug', 'feature', 'content', 'other'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export class CreateFeedbackDto {
  @ApiProperty({ minLength: 1, description: 'Nội dung chi tiết phản hồi' })
  @IsString()
  @MinLength(1)
  content: string;

  @ApiPropertyOptional({ enum: FEEDBACK_TYPES, default: 'general' })
  @IsOptional()
  @IsString()
  @IsIn(FEEDBACK_TYPES as unknown as string[])
  type?: FeedbackType;

  @ApiPropertyOptional({ description: 'Tiêu đề ngắn (tuỳ chọn)', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  subject?: string;
}
