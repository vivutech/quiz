import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsUUID,
} from 'class-validator';

/**
 * Hoàn tất bước chọn chủ đề lần đầu — bắt buộc tối thiểu 3 (xem plan §5.4).
 *
 * Sau khi gọi endpoint này thành công, BE sẽ:
 *   1. Tạo các UserSubjectFollow rows (hoặc skip nếu đã có).
 *   2. Increment Topic.followerCount cho từng topic.
 *   3. Set User.hasCompletedTopicOnboarding = true.
 *
 * Toàn bộ trong cùng một $transaction để không có drift giữa flag và data.
 */
export class CompleteOnboardingDto {
  @ApiProperty({
    type: [String],
    minItems: 3,
    maxItems: 50,
    description:
      'Danh sách Topic UUID. Tối thiểu 3, tối đa 50 (cap soft, FE warn từ 30+).',
    example: [
      '7f3e9d2a-4c5b-4f6e-9a1c-8b2d3e4f5a6b',
      '8a4f0e3b-5d6c-5g7f-0b2d-9c3e4f5g6h7c',
      '9b5g1f4c-6e7d-6h8g-1c3e-0d4f5g6h7i8d',
    ],
  })
  @IsArray()
  @ArrayMinSize(3, { message: 'Phải chọn tối thiểu 3 chủ đề' })
  @ArrayMaxSize(50, { message: 'Tối đa 50 chủ đề mỗi lần' })
  @ArrayUnique({ message: 'Không được chọn trùng chủ đề' })
  @IsUUID('4', { each: true, message: 'subjectIds phải là danh sách UUID hợp lệ' })
  subjectIds!: string[];
}
