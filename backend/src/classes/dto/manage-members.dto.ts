import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsUUID } from 'class-validator';

export class ManageClassMembersDto {
  @ApiProperty({ type: [String], description: 'Danh sách userId thao tác (add/remove)' })
  @IsArray()
  @IsUUID('4', { each: true })
  userIds: string[];
}
