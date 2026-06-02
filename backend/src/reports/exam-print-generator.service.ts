/**
 * Exam Print PDF generator — render đề thi ra giấy A4/A5.
 *
 * Variants:
 *   - student: chỉ câu hỏi + đáp án A/B/C/D (MCQ) hoặc ô trắng (ESSAY)
 *   - teacher: kèm đáp án đúng + giải thích sau mỗi câu
 *
 * Config:
 *   - paperSize: A4 | A5
 *   - fontSize: số pt (default 12)
 *   - shuffleQuestions: shuffle thứ tự câu
 *   - shuffleOptions: shuffle A/B/C/D mỗi câu
 *   - headerText: custom header (vd: tên trường + năm học)
 *   - watermark: text watermark đè nền (vd: "BẢN MẪU")
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PdfPrinter = require('pdfmake');
import { PrismaService } from '../prisma/prisma.service';

type TFontDictionary = Record<
  string,
  { normal: string; bold: string; italics: string; bolditalics: string }
>;

export interface PrintExamOptions {
  variant?: 'student' | 'teacher';
  paperSize?: 'A4' | 'A5';
  fontSize?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  headerText?: string | null;
  watermark?: string | null;
}

@Injectable()
export class ExamPrintGeneratorService {
  private fonts: TFontDictionary;

  constructor(private readonly prisma: PrismaService) {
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
    const resolveFont = (filename: string): string => {
      const candidate = path.join(robotoDir, filename);
      if (fs.existsSync(candidate)) return candidate;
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

  async generate(examId: string, opts: PrintExamOptions = {}): Promise<Buffer> {
    const {
      variant = 'student',
      paperSize = 'A4',
      fontSize = 12,
      shuffleQuestions = false,
      shuffleOptions = false,
      headerText = null,
      watermark = null,
    } = opts;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            examQuestions: {
              orderBy: { orderIndex: 'asc' },
              include: { question: true },
            },
          },
        },
      },
    });
    if (!exam) throw new NotFoundException(`Không tìm thấy đề thi ${examId}`);

    // Flatten + optional shuffle
    interface PrintItem {
      sectionTitle: string;
      sectionOrder: number;
      points: number;
      questionContent: string;
      questionType: string;
      options: string[] | null;
      correctAnswer: unknown;
      explanation: string | null;
    }
    const items: PrintItem[] = [];
    for (const sec of exam.sections) {
      for (const eq of sec.examQuestions) {
        if (!eq.question) continue;
        const opts = this.parseOptions(eq.question.options);
        items.push({
          sectionTitle: sec.title ?? `Phần ${sec.orderIndex + 1}`,
          sectionOrder: sec.orderIndex,
          points: Number(eq.points),
          questionContent: this.stripHtml(eq.question.content),
          questionType: eq.question.type,
          options: shuffleOptions && opts ? this.shuffle([...opts]) : opts,
          correctAnswer: eq.question.correctAnswer,
          explanation: eq.question.explanation ? this.stripHtml(eq.question.explanation) : null,
        });
      }
    }
    if (shuffleQuestions) {
      this.shuffle(items);
    }

    // Build PDF content
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const content: any[] = [];

    // Header text custom (nếu có)
    if (headerText) {
      content.push({ text: headerText, alignment: 'center', fontSize: fontSize - 1, italics: true, margin: [0, 0, 0, 8] });
    }

    // Title + meta
    content.push({ text: 'ĐỀ THI', alignment: 'center', bold: true, fontSize: fontSize + 6, margin: [0, 0, 0, 4] });
    content.push({ text: exam.title, alignment: 'center', bold: true, fontSize: fontSize + 2, margin: [0, 0, 0, 4] });
    const metaLines: string[] = [];
    if (exam.timeLimitMins) metaLines.push(`Thời gian: ${exam.timeLimitMins} phút`);
    metaLines.push(`Số câu: ${items.length}`);
    metaLines.push(`Mã đề: ${exam.id.slice(0, 8).toUpperCase()}`);
    content.push({ text: metaLines.join('   ·   '), alignment: 'center', fontSize: fontSize - 1, margin: [0, 0, 0, 4] });

    // Variant badge
    if (variant === 'teacher') {
      content.push({
        text: '— BẢN GIÁO VIÊN (có đáp án) —',
        alignment: 'center',
        bold: true,
        color: '#dc2626',
        fontSize: fontSize - 1,
        margin: [0, 0, 0, 12],
      });
    } else {
      content.push({
        text: 'Họ tên: ___________________________ Lớp: ____________ SBD: ____________',
        fontSize: fontSize - 1,
        margin: [0, 6, 0, 12],
      });
    }

    // Group items by section
    const sectionGroups = new Map<number, PrintItem[]>();
    for (const it of items) {
      const arr = sectionGroups.get(it.sectionOrder) ?? [];
      arr.push(it);
      sectionGroups.set(it.sectionOrder, arr);
    }

    let questionNum = 0;
    for (const [secOrder, secItems] of [...sectionGroups.entries()].sort((a, b) => a[0] - b[0])) {
      const secTitle = secItems[0].sectionTitle;
      content.push({
        text: secTitle.toUpperCase(),
        bold: true,
        fontSize: fontSize + 1,
        margin: [0, 12, 0, 8],
        decoration: 'underline',
      });

      for (const it of secItems) {
        questionNum += 1;
        content.push({
          text: `Câu ${questionNum} (${it.points} điểm): ${it.questionContent}`,
          bold: false,
          fontSize,
          margin: [0, 8, 0, 4],
        });

        // Render answer options theo type
        if (it.questionType === 'SINGLE_CHOICE' || it.questionType === 'MULTI_CHOICE') {
          if (it.options && it.options.length > 0) {
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            for (let i = 0; i < it.options.length; i++) {
              content.push({
                text: `  ${letters[i] ?? '?'}.  ${it.options[i]}`,
                fontSize,
                margin: [12, 2, 0, 2],
              });
            }
          }
        } else if (it.questionType === 'TRUE_FALSE') {
          content.push({ text: '  A. Đúng       B. Sai', fontSize, margin: [12, 2, 0, 2] });
        } else if (it.questionType === 'ESSAY') {
          // Vẽ ô trắng 4-6 dòng cho học sinh viết
          for (let i = 0; i < 5; i++) {
            content.push({ text: ' ', margin: [0, 4, 0, 4], decoration: 'underline', decorationColor: '#d1d5db' });
          }
        }

        // Teacher variant — thêm đáp án + giải thích
        if (variant === 'teacher') {
          content.push({
            text: `► Đáp án: ${this.fmtCorrectAnswer(it.correctAnswer)}`,
            color: '#16a34a',
            italics: true,
            fontSize: fontSize - 1,
            margin: [0, 4, 0, 2],
          });
          if (it.explanation) {
            content.push({
              text: `► Giải thích: ${it.explanation}`,
              color: '#475569',
              italics: true,
              fontSize: fontSize - 1,
              margin: [0, 2, 0, 4],
            });
          }
        }
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const docDefinition: any = {
      defaultStyle: { font: 'Roboto', fontSize },
      pageSize: paperSize,
      pageOrientation: 'portrait',
      pageMargins: [40, 60, 40, 60],
      info: {
        title: exam.title,
        author: 'sQUIZ SFB',
      },
      content,
      footer: (currentPage: number, pageCount: number) => ({
        text: `Trang ${currentPage} / ${pageCount}`,
        alignment: 'center',
        fontSize: fontSize - 2,
        color: '#94a3b8',
        margin: [0, 20, 0, 0],
      }),
    };
    if (watermark) {
      docDefinition.watermark = {
        text: watermark,
        color: '#e5e7eb',
        opacity: 0.3,
        bold: true,
        italics: false,
        angle: -30,
      };
    }

    const printer = new PdfPrinter(this.fonts);
    const pdfDoc = printer.createPdfKitDocument(docDefinition);

    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (c: Buffer) => chunks.push(c));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', reject);
      pdfDoc.end();
    });
  }

  /**
   * Parse options từ Question.options JSON. Schema có thể là:
   *   - Array<string> — list MCQ choices
   *   - { choices: string[] } — wrapped object
   *   - null cho ESSAY/TRUE_FALSE
   */
  private parseOptions(raw: unknown): string[] | null {
    if (!raw) return null;
    if (Array.isArray(raw)) return raw.map((x) => this.stripHtml(String(x)));
    if (typeof raw === 'object') {
      const o = raw as Record<string, unknown>;
      if (Array.isArray(o.choices)) return o.choices.map((x) => this.stripHtml(String(x)));
    }
    return null;
  }

  /** Strip HTML tags + decode common entities cho print plain text. */
  private stripHtml(s: string): string {
    return s
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Format correctAnswer cho teacher variant. */
  private fmtCorrectAnswer(raw: unknown): string {
    if (raw == null) return '(không có)';
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw)) return raw.map(String).join(', ');
    if (typeof raw === 'object') {
      const o = raw as Record<string, unknown>;
      if ('correct' in o) return String(o.correct);
      if ('value' in o) return String(o.value);
      try {
        return JSON.stringify(o);
      } catch {
        return '(không hiển thị)';
      }
    }
    return String(raw);
  }

  /** Fisher-Yates shuffle in-place. */
  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}
