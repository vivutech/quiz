import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CreateImportJobDto {
  @ApiProperty({ description: 'URL file nguồn (MinIO/S3 hoặc đường dẫn đã upload)' })
  @IsString()
  @MinLength(1)
  sourceFileUrl: string;
}
