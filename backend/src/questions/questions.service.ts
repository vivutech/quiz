import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';

const questionInclude = {
  topic: { include: { category: { select: { id: true, name: true } } } },
  questionTags: { include: { tag: true } },
} as const;

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(topicId?: string) {
    return this.prisma.question.findMany({
      where: topicId ? { topicId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: questionInclude,
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.question.findUnique({
      where: { id },
      include: questionInclude,
    });
    if (!row) throw new NotFoundException('Không tìm thấy câu hỏi');
    return row;
  }

  async create(dto: CreateQuestionDto) {
    await this.prisma.topic.findFirstOrThrow({ where: { id: dto.topicId } });
    const { tagIds, options, correctAnswer, mediaUrls } = dto;
    const data: Prisma.QuestionCreateInput = {
      topic: { connect: { id: dto.topicId } },
      type: dto.type,
      content: dto.content,
      difficulty: dto.difficulty,
      options: options === undefined ? undefined : (options as Prisma.InputJsonValue),
      correctAnswer:
        correctAnswer === undefined ? undefined : (correctAnswer as Prisma.InputJsonValue),
      sampleAnswer: dto.sampleAnswer,
      explanation: dto.explanation,
      mediaUrls:
        mediaUrls !== undefined
          ? (mediaUrls as Prisma.InputJsonValue)
          : ([] as unknown as Prisma.InputJsonValue),
    };
    return this.prisma.question.create({
      data: {
        ...data,
        questionTags: tagIds?.length
          ? {
              create: tagIds.map((tagId) => ({
                tag: { connect: { id: tagId } },
              })),
            }
          : undefined,
      },
      include: questionInclude,
    });
  }

  async update(id: string, dto: UpdateQuestionDto) {
    await this.findOne(id);
    const { tagIds, options, correctAnswer, mediaUrls, topicId, type, content, difficulty, sampleAnswer, explanation } =
      dto;
    const data: Prisma.QuestionUpdateInput = {
      type,
      content,
      difficulty,
      sampleAnswer,
      explanation,
      topic: topicId ? { connect: { id: topicId } } : undefined,
      options: options === undefined ? undefined : (options as Prisma.InputJsonValue),
      correctAnswer:
        correctAnswer === undefined ? undefined : (correctAnswer as Prisma.InputJsonValue),
      mediaUrls:
        mediaUrls === undefined ? undefined : (mediaUrls as Prisma.InputJsonValue),
    };
    if (tagIds) {
      await this.prisma.questionTag.deleteMany({ where: { questionId: id } });
      await this.prisma.question.update({
        where: { id },
        data: {
          ...data,
          questionTags: {
            create: tagIds.map((tid) => ({ tag: { connect: { id: tid } } })),
          },
        },
      });
      return this.findOne(id);
    }
    return this.prisma.question.update({
      where: { id },
      data,
      include: questionInclude,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.question.delete({ where: { id } });
  }
}
