import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsNumber } from 'class-validator';

export class CreateMediaDto {
  @ApiProperty({ description: 'S3/MinIO key' })
  @IsString()
  storageKey!: string;

  @ApiProperty({ description: 'Public URL to access the object' })
  @IsString()
  url!: string;

  @ApiProperty({ description: 'Original file name' })
  @IsString()
  fileName!: string;

  @ApiProperty({ description: 'MIME type', required: false })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiProperty({ description: 'Size in bytes', required: false })
  @IsOptional()
  @IsNumber()
  sizeBytes?: number;

  @ApiProperty({ description: 'Optional folder id', required: false })
  @IsOptional()
  @IsString()
  folderId?: string;
}
