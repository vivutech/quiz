import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateFolderDto {
  @ApiProperty({ description: 'Folder name' })
  @IsString()
  name!: string;

  @ApiProperty({ description: 'Parent folder id', required: false })
  @IsOptional()
  @IsString()
  parentId?: string;
}
