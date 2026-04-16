import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateTopicDto {
  @ApiProperty()
  @IsUUID()
  categoryId: string;

  @ApiProperty({
    description:
      'Ma chu de TOPIC_CODE (duy nhat). Dung de tu sinh Question ID dang TOPIC_CODE-TYPE_CODE-00001.',
    example: 'ATGT',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, '') : value))
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/, {
    message: 'Chi A-Z, 0-9 va dau gach ngang giua cac cum (vi du ATGT, PCCC-LUAT)',
  })
  code: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name: string;
}
