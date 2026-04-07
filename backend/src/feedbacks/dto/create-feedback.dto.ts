import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CreateFeedbackDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  content: string;
}
