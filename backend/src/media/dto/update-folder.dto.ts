import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class UpdateFolderDto {
  @ApiProperty({ description: 'New folder name' })
  @IsString()
  name!: string;
}
