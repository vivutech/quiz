import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@squiz.local' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  /** @IsEmail() loại bỏ một số domain dev (.local) — dùng pattern rộng hơn */
  @Matches(/^[^@\s]+@[^@\s]+$/, { message: 'Email không hợp lệ' })
  email: string;

  @ApiProperty({ example: 'Admin@123' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(6)
  password: string;
}
