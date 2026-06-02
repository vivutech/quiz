/**
 * Excel generator cho bảng điểm — dùng `xlsx` package (đã có trong package.json).
 *
 * Output: Buffer cho controller streaming về client với Content-Type chuẩn.
 *
 * Layout sheet:
 *   - Row 1-4: Header (tên lớp, khoá, đề, ngày xuất)
 *   - Row 6: Tiêu đề cột
 *   - Row 7+: data per student
 *   - Footer: summary (TB lớp, median, tổng lượt)
 */

import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import type { ClassGradeReport } from './reports.service';

@Injectable()
export class ExcelGeneratorService {
  generateClassGrades(report: ClassGradeReport): Buffer {
    const ws_data: (string | number | null)[][] = [];

    // Header rows
    ws_data.push([`BẢNG ĐIỂM LỚP — ${report.className}`]);
    ws_data.push([`Khoá học: ${report.courseName}`]);
    if (report.examName) ws_data.push([`Đề thi: ${report.examName}`]);
    ws_data.push([`Ngày xuất: ${this.fmtDate(report.generatedAt)}`]);
    if (report.filters.from || report.filters.to) {
      ws_data.push([
        `Khoảng thời gian: ${report.filters.from ?? 'từ đầu'} → ${report.filters.to ?? 'hiện tại'}`,
      ]);
    }
    ws_data.push([]); // blank row

    // Column headers
    const headers = [
      'STT',
      'Họ tên',
      'Email',
      'Số lượt thi',
      'Đã hoàn thành',
      'Điểm TB (%)',
      'Cao nhất (%)',
      'Thấp nhất (%)',
      'Tỷ lệ hoàn thành (%)',
      'Lần làm cuối',
    ];
    ws_data.push(headers);

    // Data rows
    for (const r of report.rows) {
      ws_data.push([
        r.stt,
        r.fullName,
        r.email,
        r.attemptCount,
        r.completedCount,
        r.avgPercent ?? '—',
        r.bestPercent ?? '—',
        r.worstPercent ?? '—',
        r.completionRate ?? '—',
        r.lastAttemptAt ? this.fmtDateShort(r.lastAttemptAt) : '—',
      ]);
    }

    // Summary footer
    ws_data.push([]);
    ws_data.push(['TỔNG KẾT LỚP']);
    ws_data.push(['Tổng học viên', report.summary.studentCount]);
    ws_data.push(['Học viên đã tham gia', report.summary.activeStudentCount]);
    ws_data.push(['Điểm TB lớp (%)', report.summary.avgPercent ?? '—']);
    ws_data.push(['Điểm Trung vị (%)', report.summary.medianPercent ?? '—']);
    ws_data.push(['Tổng lượt thi', report.summary.totalAttempts]);

    const ws = XLSX.utils.aoa_to_sheet(ws_data);

    // Column widths để dễ nhìn — auto-fit không hỗ trợ bởi xlsx CE.
    ws['!cols'] = [
      { wch: 5 },  // STT
      { wch: 30 }, // Họ tên
      { wch: 28 }, // Email
      { wch: 10 }, // Số lượt
      { wch: 12 }, // Hoàn thành
      { wch: 12 }, // Điểm TB
      { wch: 12 }, // Cao nhất
      { wch: 12 }, // Thấp nhất
      { wch: 18 }, // Tỷ lệ
      { wch: 18 }, // Lần cuối
    ];

    // Merge header row 1 cho đẹp (occupy 10 cols)
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }, // Row 1
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bảng điểm');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return buf as Buffer;
  }

  private fmtDate(d: Date): string {
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private fmtDateShort(d: Date): string {
    return d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
}
