import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTopicDto } from './dto/create-topic.dto';
import { UpdateTopicDto } from './dto/update-topic.dto';

@Injectable()
export class TopicsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(categoryId?: string) {
    return this.prisma.topic.findMany({
      where: categoryId ? { categoryId } : undefined,
      orderBy: { name: 'asc' },
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.topic.findUnique({
      where: { id },
      include: { category: { select: { id: true, name: true } } },
    });
    if (!row) throw new NotFoundException('Không tìm thấy chủ đề');
    return row;
  }

  async create(dto: CreateTopicDto) {
    await this.prisma.category.findFirstOrThrow({ where: { id: dto.categoryId } });
    return this.prisma.topic.create({
      data: { categoryId: dto.categoryId, name: dto.name },
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async update(id: string, dto: UpdateTopicDto) {
    await this.findOne(id);
    return this.prisma.topic.update({
      where: { id },
      data: dto,
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.topic.delete({ where: { id } });
  }
}
