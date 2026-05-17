// Backward-compat re-exports — đổi từ Department sang Course.
// TODO: bỏ file này khi tất cả import đã chuyển sang `courses.model.ts`.
import type { CourseDetail, CourseRow, CourseUserOpt } from './courses.model';

/** @deprecated Use `CourseRow` */
export type DepartmentRow = CourseRow;
/** @deprecated Use `CourseUserOpt` */
export type DepartmentUserOpt = CourseUserOpt;
/** @deprecated Use `CourseDetail` */
export type DepartmentDetail = CourseDetail;
