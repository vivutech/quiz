import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsUUID } from 'class-validator';

export class AddCourseUsersDto {
  @ApiProperty({ type: [String], description: 'Danh sách userId sẽ được gán vào khoá học này' })
  @IsArray()
  @IsUUID('4', { each: true })
  userIds: string[];
}
