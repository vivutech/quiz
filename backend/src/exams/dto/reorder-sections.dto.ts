import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsUUID } from 'class-validator';

export class ReorderSectionsDto {
  @ApiProperty({ type: [String], description: 'Danh sách sectionId theo thứ tự mới (0..n-1)' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  sectionIds: string[];
}

