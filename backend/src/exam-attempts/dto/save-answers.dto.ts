import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

export class SaveAnswersDto {
  @ApiProperty({ description: 'Key = id của exam_attempt_questions, value = đáp án (JSON)' })
  @IsObject()
  answersState: Record<string, unknown>;
}
