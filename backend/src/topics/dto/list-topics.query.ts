import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export enum TopicSortKey {
  POPULAR = 'popular', // followerCount DESC, default
  NAME = 'name',       // name ASC
  NEWEST = 'newest',   // createdAt DESC
}

export class ListTopicsQuery {
  @ApiPropertyOptional({ description: 'Filter theo category' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Search theo name' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({
    description: 'Chỉ lấy topic user hiện tại đang follow',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  followedByMe?: boolean;

  @ApiPropertyOptional({ enum: TopicSortKey, default: TopicSortKey.POPULAR })
  @IsOptional()
  @IsEnum(TopicSortKey)
  sort?: TopicSortKey;

  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
