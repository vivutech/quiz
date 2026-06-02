/**
 * PDF generator cho bảng điểm — dùng `pdfmake` package.
 *
 * pdfmake là pure JS (không cần Chromium/Puppeteer). Layout config via JSON.
 *
 * Vietnamese font: Roboto bundled trong pdfmake.build/fonts/Roboto/ hỗ trợ
 * dấu tiếng Việt (Roboto-Regular, Roboto-Medium, Roboto-Italic, Roboto-MediumItalic).
 */

import { Injectable } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PdfPrinter = require('pdfmake');
import type { ClassGradeReport } from './reports.service';

// pdfmake không có @types official — inline shape tối thiểu cho TS happy.
// Field nào ta dùng thực sự thì khai báo, còn lại dùng `Record<string, unknown>`.
type TFontDictionary = Record<
  string,
  { normal: string; bold: string; italics: string; bolditalics: string }
>;

@Injectable()
export class PdfGeneratorService {
  private fonts: TFontDictionary;

  constructor() {
    // Roboto fonts bundled trong pdfmake — đường dẫn vfs xài runtime path
    const robotoDir = path.join(
      __dirname,
      '..',
      '..',
      'node_modules',
      'pdfmake',
      'build',
      'fonts',
      'Roboto',
    );
    // Fallback: nếu build directory khác (vd: dist after build), cố parse node_modules
    // tương đối từ cwd của process.
    const resolveFont = (filename: string): string => {
      const candidate = path.join(robotoDir, filename);
      if (fs.existsSync(candidate)) return candidate;
      // Try resolving from project root (works after build → dist/)
      const altPath = path.join(process.cwd(), 'node_modules/pdfmake/build/fonts/Roboto', filename);
      if (fs.existsSync(altPath)) return altPath;
      throw new Error(`pdfmake font not found: ${filename}`);
    };

    this.fonts = {
      Roboto: {
        normal: resolveFont('Roboto-Regular.ttf'),
        bold: resolveFont('Roboto-Medium.ttf'),
        italics: resolveFont('Roboto-Italic.ttf'),
        bolditalics: resolveFont('Roboto-MediumItalic.ttf'),
      },
    };
  }

  async generateClassGrades(report: ClassGradeReport): Promise<Buffer> {
    const printer = new PdfPrinter(this.fonts);

    // Build table body: header row + data rows
    const tableBody: (string | number)[][] = [
      ['STT', 'Họ tên', 'Email', 'Lượt', 'HT', 'TB%', 'Cao%', 'Thấp%', 'Tỷ lệ%'],
      ...report.rows.map((r) => [
        r.stt,
        r.fullName,
        r.email,
        r.attemptCount,
        r.completedCount,
        r.avgPercent ?? '—',
        r.bestPercent ?? '—',
        r.worstPercent ?? '—',
        r.completionRate ?? '—',
      ]),
    ];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const docDefinition: any = {
      defaultStyle: { font: 'Roboto', fontSize: 10 },
      pageSize: 'A4',
      pageOrientation: 'landscape',
      pageMargins: [40, 60, 40, 60],
      info: {
        title: `Bảng điểm lớp ${report.className}`,
        author: 'sQUIZ SFB',
      },
      content: [
        { text: 'BẢNG ĐIỂM LỚP HỌC', style: 'title' },
        { text: report.className, style: 'subtitle' },
        { text: `Khoá học: ${report.courseName}`, margin: [0, 0, 0, 4] },
        ...(report.examName
          ? [{ text: `Đề thi: ${report.examName}`, margin: [0, 0, 0, 4] as [number, number, number, number] }]
          : []),
        { text: `Ngày xuất: ${this.fmtDate(report.generatedAt)}`, margin: [0, 0, 0, 16] },
        {
          table: {
            headerRows: 1,
            widths: ['auto', '*', '*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
            body: tableBody.map((row, idx) =>
              row.map((cell) => ({
                text: String(cell),
                bold: idx === 0,
                fillColor: idx === 0 ? '#E0E7FF' : null,
                alignment: idx === 0 || typeof cell === 'number' ? 'center' : 'left',
              })),
            ),
          },
          layout: 'lightHorizontalLines',
        },
        { text: '', margin: [0, 16, 0, 0] },
        { text: 'TỔNG KẾT LỚP', style: 'sectionTitle' },
        { text: `Tổng học viên: ${report.summary.studentCount}` },
        { text: `Học viên đã tham gia: ${report.summary.activeStudentCount}` },
        {
          text: `Điểm TB lớp: ${report.summary.avgPercent != null ? report.summary.avgPercent + '%' : '—'}`,
        },
        {
          text: `Điểm trung vị: ${report.summary.medianPercent != null ? report.summary.medianPercent + '%' : '—'}`,
        },
        { text: `Tổng lượt thi: ${report.summary.totalAttempts}` },
      ],
      styles: {
        title: { fontSize: 18, bold: true, alignment: 'center', margin: [0, 0, 0, 6] },
        subtitle: { fontSize: 14, bold: true, alignment: 'center', margin: [0, 0, 0, 16] },
        sectionTitle: { fontSize: 12, bold: true, margin: [0, 0, 0, 8] },
      },
    };

    const pdfDoc = printer.createPdfKitDocument(docDefinition);

    // Collect stream chunks → Buffer
    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', reject);
      pdfDoc.end();
    });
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
}
