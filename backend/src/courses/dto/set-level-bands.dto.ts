import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class CourseLevelBandItemDto {
  @ApiProperty({ description: 'Level UUID' })
  @IsUUID()
  levelId: string;

  @ApiProperty({ description: 'Mốc điểm % tối thiểu để đạt Level này (0–100)' })
  @Min(0)
  @Max(100)
  minPercent: number;
}

export class SetCourseLevelBandsDto {
  @ApiProperty({
    type: [CourseLevelBandItemDto],
    description: 'Thang điểm→Level của khoá. Gửi [] để xoá hết (đề Kiểm tra Level sẽ không publish được).',
  })
  @IsArray()
  @ArrayUnique((b: CourseLevelBandItemDto) => b.levelId)
  @ValidateNested({ each: true })
  @Type(() => CourseLevelBandItemDto)
  bands: CourseLevelBandItemDto[];
}
