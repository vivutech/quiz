import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString } from 'class-validator';

export class UpsertCmsRolePermissionsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  ADMIN: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  TEACHER: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  STUDENT: string[];
}

