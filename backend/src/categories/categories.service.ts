import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { findUniqueCategorySlug } from './utils/slug';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async findOne(id: string) {
    const row = await this.prisma.category.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Không tìm thấy danh mục');
    return row;
  }

  async create(dto: CreateCategoryDto) {
    // slug NOT NULL — auto-generate từ name nếu DTO không truyền.
    // Nếu admin truyền slug tay, vẫn check unique (Prisma raise P2002, ta convert
    // sang ConflictException 409 cho UX rõ ràng).
    const slug = dto.slug
      ? dto.slug
      : await findUniqueCategorySlug(this.prisma, dto.name);
    if (dto.slug) {
      const existed = await this.prisma.category.findUnique({
        where: { slug: dto.slug },
        select: { id: true },
      });
      if (existed) throw new ConflictException('Slug đã được dùng');
    }
    return this.prisma.category.create({ data: { name: dto.name, slug } });
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const current = await this.findOne(id);
    const data: { name?: string; slug?: string } = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) {
      // Admin truyền slug rỗng (`""`) → regenerate từ name hiện tại.
      const trimmed = dto.slug.trim();
      if (trimmed === '') {
        const sourceName = dto.name ?? current.name;
        data.slug = await findUniqueCategorySlug(this.prisma, sourceName, id);
      } else {
        const existed = await this.prisma.category.findUnique({
          where: { slug: trimmed },
          select: { id: true },
        });
        if (existed && existed.id !== id) {
          throw new ConflictException('Slug đã được dùng');
        }
        data.slug = trimmed;
      }
    }
    return this.prisma.category.update({ where: { id }, data });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.category.delete({ where: { id } });
  }
}
