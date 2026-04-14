import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsUUID } from 'class-validator';

export class AddDepartmentUsersDto {
  @ApiProperty({ type: [String], description: 'Danh sách userId sẽ được gán vào đơn vị này' })
  @IsArray()
  @IsUUID('4', { each: true })
  userIds: string[];
}

