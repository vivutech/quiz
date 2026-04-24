import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ReplyFeedbackDto {
  @ApiProperty({ minLength: 1, maxLength: 4000, description: 'Nội dung phản hồi của quản trị' })
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  reply: string;
}
