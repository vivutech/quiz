import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AssignMemberLevelDto {
  @ApiProperty({ description: 'Level UUID để gán cho học viên trong khoá' })
  @IsUUID()
  levelId: string;
}
