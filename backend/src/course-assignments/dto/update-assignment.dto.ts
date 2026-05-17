import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateAssignmentDto } from './create-assignment.dto';

/**
 * Update assignment — không cho đổi `examId` và `type` (xoá tạo mới nếu cần).
 */
export class UpdateAssignmentDto extends PartialType(
  OmitType(CreateAssignmentDto, ['examId', 'type'] as const),
) {}
