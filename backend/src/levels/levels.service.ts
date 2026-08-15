import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLevelDto } from './dto/create-level.dto';
import { UpdateLevelDto } from './dto/update-level.dto';

@Injectable()
export class LevelsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.level.findMany({
      orderBy: { orderIndex: 'asc' },
      include: { _count: { select: { questions: true } } },
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.level.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    if (!row) throw new NotFoundException('Không tìm thấy Level');
    return row;
  }

  async create(dto: CreateLevelDto) {
    const code = dto.code.trim().toUpperCase();
    const [codeExists, orderExists] = await Promise.all([
      this.prisma.level.findUnique({ where: { code }, select: { id: true } }),
      this.prisma.level.findUnique({
        where: { orderIndex: dto.orderIndex },
        select: { id: true },
      }),
    ]);
    if (codeExists) throw new ConflictException(`Mã Level "${code}" đã tồn tại`);
    if (orderExists) {
      throw new ConflictException(`Thứ tự ${dto.orderIndex} đã được Level khác dùng`);
    }

    return this.prisma.level.create({
      data: {
        code,
        name: dto.name.trim(),
        orderIndex: dto.orderIndex,
        description: dto.description?.trim() || null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateLevelDto) {
    await this.findOne(id);

    if (dto.orderIndex !== undefined) {
      const conflict = await this.prisma.level.findUnique({
        where: { orderIndex: dto.orderIndex },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Thứ tự ${dto.orderIndex} đã được Level khác dùng`);
      }
    }
    if (dto.code !== undefined) {
      const code = dto.code.trim().toUpperCase();
      const conflict = await this.prisma.level.findUnique({
        where: { code },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Mã Level "${code}" đã tồn tại`);
      }
    }

    return this.prisma.level.update({
      where: { id },
      data: {
        code: dto.code?.trim().toUpperCase(),
        name: dto.name?.trim(),
        orderIndex: dto.orderIndex,
        description: dto.description?.trim(),
        isActive: dto.isActive,
      },
    });
  }

  async remove(id: string) {
    const level = await this.prisma.level.findUnique({
      where: { id },
      include: {
        _count: { select: { questions: true, randomSections: true } },
      },
    });
    if (!level) throw new NotFoundException('Không tìm thấy Level');

    if (level._count.randomSections > 0) {
      throw new BadRequestException(
        `Còn ${level._count.randomSections} phần thi đang lọc bốc câu theo Level này. Hãy đổi cấu hình phần thi trước khi xoá.`,
      );
    }
    if (level._count.questions > 0) {
      throw new BadRequestException(
        `Còn ${level._count.questions} câu hỏi đang gắn Level này. Hãy chuyển câu hỏi sang Level khác (hoặc bỏ gán) trước khi xoá.`,
      );
    }

    await this.prisma.level.delete({ where: { id } });
    return { ok: true };
  }
}
