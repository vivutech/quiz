import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
    if (!row) throw new NotFoundException('Kh\u00f4ng t\u00ecm th\u1ea5y ch\u1ee7 \u0111\u1ec1');
    return row;
  }

  async create(dto: CreateTopicDto) {
    await this.prisma.category.findFirstOrThrow({ where: { id: dto.categoryId } });
    try {
      return await this.prisma.topic.create({
        data: {
          categoryId: dto.categoryId,
          name: dto.name.trim(),
          code: dto.code,
        },
        include: { category: { select: { id: true, name: true } } },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002' &&
        Array.isArray((e.meta as any)?.target) &&
        ((e.meta as any).target as string[]).includes('code')
      ) {
        throw new BadRequestException('M\u00e3 ch\u1ee7 \u0111\u1ec1 (code) \u0111\u00e3 t\u1ed3n t\u1ea1i');
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateTopicDto) {
    await this.findOne(id);
    const data: Prisma.TopicUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.categoryId !== undefined) data.category = { connect: { id: dto.categoryId } };
    if (dto.code !== undefined) {
      data.code = dto.code?.trim()
        ? dto.code.trim().toUpperCase().replace(/\s+/g, '')
        : null;
    }
    try {
      return await this.prisma.topic.update({
        where: { id },
        data,
        include: { category: { select: { id: true, name: true } } },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002' &&
        Array.isArray((e.meta as any)?.target) &&
        ((e.meta as any).target as string[]).includes('code')
      ) {
        throw new BadRequestException('M\u00e3 ch\u1ee7 \u0111\u1ec1 (code) \u0111\u00e3 t\u1ed3n t\u1ea1i');
      }
      throw e;
    }
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.topic.delete({ where: { id } });
  }
}
