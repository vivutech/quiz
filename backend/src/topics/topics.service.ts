import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SubjectStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CompleteOnboardingDto } from './dto/complete-onboarding.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { ListTopicsQuery, TopicSortKey } from './dto/list-topics.query';
import { UpdateTopicDto } from './dto/update-topic.dto';
import { findUniqueSlug } from './utils/slug';

@Injectable()
export class TopicsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Phase 5b helper — Subject không còn relation `questions` (drop topicId).
   * Aggregate _count.questions trong app layer từ chapters[]._count.questions.
   */
  private withQuestionCount<T extends { _count: { chapters: number; followers: number } } & { chapters: Array<{ _count: { questions: number } }> }>(row: T) {
    const qCount = row.chapters.reduce((sum, ch) => sum + (ch._count?.questions ?? 0), 0);
    const { chapters: _chapters, ...rest } = row;
    return { ...rest, _count: { ...row._count, questions: qCount } };
  }

  async findAll(categoryId?: string) {
    const rows = await this.prisma.subject.findMany({
      where: categoryId ? { categoryId } : undefined,
      orderBy: { name: 'asc' },
      include: {
        category: { select: { id: true, name: true } },
        _count: { select: { followers: true, chapters: true } },
        chapters: { select: { _count: { select: { questions: true } } } },
      },
    });
    return rows.map((r) => this.withQuestionCount(r));
  }

  async findOne(id: string) {
    const row = await this.prisma.subject.findUnique({
      where: { id },
      // �� count.questions tổng hợp từ chapters[]._count.questions (app layer)
      include: {
        category: { select: { id: true, name: true } },
        _count: { select: { followers: true, chapters: true } },
        chapters: { select: { _count: { select: { questions: true } } } },
      },
    });
    if (!row) throw new NotFoundException('Kh\u00f4ng t\u00ecm th\u1ea5y m\u00f4n h\u1ecdc');
    return this.withQuestionCount(row);
  }

  async create(dto: CreateTopicDto) {
    await this.prisma.category.findFirstOrThrow({ where: { id: dto.categoryId } });
    const name = dto.name.trim();
    // Auto-generate slug so admin doesn't have to. Without this, freshly-
    // created topics had slug=null and `/learn/topics/[slug]` was unreachable
    // (the migration's backfill only handled pre-existing rows).
    const slug = await findUniqueSlug(this.prisma, name);
    try {
      return await this.prisma.subject.create({
        data: {
          categoryId: dto.categoryId,
          name,
          slug,
          code: dto.code,
        },
        include: {
          category: { select: { id: true, name: true } },
          _count: { select: { followers: true } },
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const target = ((e.meta as { target?: string[] })?.target ?? []) as string[];
        if (target.includes('code')) {
          throw new BadRequestException('M\u00e3 ch\u1ee7 \u0111\u1ec1 (code) \u0111\u00e3 t\u1ed3n t\u1ea1i');
        }
        if (target.includes('slug')) {
          throw new BadRequestException('Slug b\u1ecb tr\u00f9ng \u2014 th\u1eed l\u1ea1i');
        }
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateTopicDto) {
    const before = await this.findOne(id);
    const data: Prisma.SubjectUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.categoryId !== undefined) data.category = { connect: { id: dto.categoryId } };
    if (dto.code !== undefined) {
      data.code = dto.code?.trim()
        ? dto.code.trim().toUpperCase().replace(/\s+/g, '')
        : null;
    }
    // \u2500\u2500 Phase 5 \u2014 extended fields from the topic-follow system \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
    }
    if (dto.slug !== undefined) {
      // DTO regex already restricts to lowercase a-z/0-9/-, so .trim() is
      // enough here — no .toLowerCase() needed.
      const trimmed = dto.slug.trim();
      // Clearing the slug auto-regenerates from the (possibly updated) name —
      // admin should never end up with slug=null on a live topic.
      if (!trimmed) {
        const sourceName = dto.name?.trim() || before.name;
        data.slug = await findUniqueSlug(this.prisma, sourceName, id);
      } else {
        data.slug = trimmed;
      }
    }
    if (dto.imageUrl !== undefined) {
      // null or empty string both mean "clear the cover image"
      const trimmed = dto.imageUrl != null ? dto.imageUrl.trim() : '';
      if (trimmed === '') {
        data.imageUrl = null;
      } else {
        // Allowlist host: only accept URLs from our own S3/MinIO public base
        // to prevent SSRF + stored-XSS via SVG-on-other-origin (per security
        // audit IMPORTANT #1). The presign flow always returns a URL on this
        // base, so a legitimate admin upload always passes.
        const allowed = process.env.S3_PUBLIC_BASE_URL?.replace(/\/$/, '') ?? '';
        if (allowed === '' || !trimmed.startsWith(allowed + '/')) {
          throw new BadRequestException(
            'imageUrl phải là URL trên S3/MinIO của hệ thống — vui lòng upload lại qua nút Tải ảnh',
          );
        }
        // Block svg+xml (renderable script vector). Bucket presign already
        // gates content-type, but defend in depth.
        if (/\.svg(\?|$)/i.test(trimmed)) {
          throw new BadRequestException('Không chấp nhận file SVG cho ảnh cover');
        }
        data.imageUrl = trimmed;
      }
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }
    if (dto.iconCode !== undefined) {
      // Empty string "" → clear (back to emoji fallback). Trim to be safe.
      const trimmed = (dto.iconCode || '').trim();
      data.iconCode = trimmed === '' ? null : trimmed;
    }

    // Detect ARCHIVED transition \u2014 when admin archives a topic we MUST
    // force-unfollow every existing follower (per plan \u00a7A.5 / Q4) so the
    // topic disappears from their feeds and quick-test pools. Run inside
    // a single transaction with the update so partial failure is impossible.
    const goingArchived =
      dto.status === 'ARCHIVED' && before.status !== 'ARCHIVED';

    try {
      if (goingArchived) {
        const [, updated] = await this.prisma.$transaction([
          this.prisma.userSubjectFollow.deleteMany({ where: { subjectId: id } }),
          this.prisma.subject.update({
            where: { id },
            data: { ...data, followerCount: 0 },
            include: {
              category: { select: { id: true, name: true } },
              _count: { select: { followers: true } },
            },
          }),
        ]);
        return updated;
      }
      return await this.prisma.subject.update({
        where: { id },
        data,
        include: {
          category: { select: { id: true, name: true } },
          _count: { select: { followers: true } },
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const target = ((e.meta as { target?: string[] })?.target ?? []) as string[];
        if (target.includes('code')) {
          throw new BadRequestException('M\u00e3 ch\u1ee7 \u0111\u1ec1 (code) \u0111\u00e3 t\u1ed3n t\u1ea1i');
        }
        if (target.includes('slug')) {
          throw new BadRequestException('Slug \u0111\u00e3 t\u1ed3n t\u1ea1i \u2014 ch\u1ecdn slug kh\u00e1c');
        }
      }
      throw e;
    }
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.subject.delete({ where: { id } });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Topic Follow System — Phase 1 (student-facing)
  //
  // See: tasks/2026-04-29-topic-follow-system/requirements.md
  // followerCount is a CACHED column kept in sync via atomic increment/
  // decrement inside $transaction blocks. Drift is monitored by a weekly
  // re-sync job (TBD).
  // ═══════════════════════════════════════════════════════════════════════

  /** Public list (filter + sort + paginate). Hides HIDDEN/ARCHIVED topics
   *  and topics with zero questions (per plan A4 — admin-created shells
   *  shouldn't show in the picker until they have content). */
  async listForLearners(userId: string | null, query: ListTopicsQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const sort = query.sort ?? TopicSortKey.POPULAR;

    const where: Prisma.SubjectWhereInput = {
      status: SubjectStatus.ACTIVE,
      // Subject.questions back-relation removed — filter qua chapters chain
      chapters: { some: { questions: { some: {} } } },
    };
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.q && query.q.trim() !== '') {
      where.name = { contains: query.q.trim(), mode: 'insensitive' };
    }
    if (query.followedByMe && userId) {
      where.followers = { some: { userId } };
    }

    const orderBy: Prisma.SubjectOrderByWithRelationInput =
      sort === TopicSortKey.NAME
        ? { name: 'asc' }
        : sort === TopicSortKey.NEWEST
          ? { createdAt: 'desc' }
          : { followerCount: 'desc' };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.subject.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: this.publicSelect(userId),
      }),
      this.prisma.subject.count({ where }),
    ]);

    return {
      items: items.map((t) => this.shape(t, userId)),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /**
   * Lookup by slug. ACTIVE + HIDDEN are resolvable (HIDDEN supports deep links
   * even though it's hidden from public lists); ARCHIVED → 404.
   */
  async getBySlugForLearners(slug: string, userId: string | null) {
    const t = await this.prisma.subject.findUnique({
      where: { slug },
      select: this.publicSelect(userId),
    });
    if (!t) throw new NotFoundException('Không tìm thấy chủ đề');
    if (t.status === SubjectStatus.ARCHIVED) {
      throw new NotFoundException('Không tìm thấy chủ đề');
    }
    return this.shape(t, userId);
  }

  /**
   * Phase C — Helper nhẹ chỉ trả id+name+status (không gồm follower/category).
   * Dùng cho các endpoint phụ (`/by-slug/:slug/exams`, `/stats`) cần resolve
   * slug nhưng không cần payload đầy đủ. Áp cùng quy tắc 404 với detail page
   * (ARCHIVED ⇒ 404) để FE thấy hành vi nhất quán giữa các route.
   */
  async resolveLearnerTopicBySlug(
    slug: string,
  ): Promise<{ id: string; name: string }> {
    const t = await this.prisma.subject.findUnique({
      where: { slug },
      select: { id: true, name: true, status: true },
    });
    if (!t || t.status === SubjectStatus.ARCHIVED) {
      throw new NotFoundException('Không tìm thấy chủ đề');
    }
    return { id: t.id, name: t.name };
  }

  async listMyFollowed(userId: string) {
    const rows = await this.prisma.userSubjectFollow.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: {
        createdAt: true,
        subject: { select: this.publicSelect(userId) },
      },
    });
    return rows.map((r) => ({
      ...this.shape(r.subject, userId),
      followedAt: r.createdAt,
    }));
  }

  /** Idempotent follow. Re-follow is a no-op (no double-counting). */
  async follow(userId: string, topicId: string) {
    const t = await this.prisma.subject.findUnique({
      where: { id: topicId },
      select: { id: true, status: true },
    });
    if (!t) throw new NotFoundException('Không tìm thấy chủ đề');
    if (t.status === SubjectStatus.ARCHIVED) {
      throw new BadRequestException('Chủ đề đã ngừng hoạt động');
    }

    const existing = await this.prisma.userSubjectFollow.findUnique({
      where: { userId_subjectId: { userId, subjectId: topicId } },
      select: { userId: true },
    });
    if (existing) return { followed: true, alreadyFollowing: true };

    await this.prisma.$transaction([
      this.prisma.userSubjectFollow.create({ data: { userId, subjectId: topicId } }),
      this.prisma.subject.update({
        where: { id: topicId },
        data: { followerCount: { increment: 1 } },
      }),
    ]);
    return { followed: true, alreadyFollowing: false };
  }

  /** Idempotent unfollow. Already-unfollowed is a no-op (no negative count). */
  async unfollow(userId: string, topicId: string) {
    const existing = await this.prisma.userSubjectFollow.findUnique({
      where: { userId_subjectId: { userId, subjectId: topicId } },
      select: { userId: true },
    });
    if (!existing) return { followed: false, alreadyUnfollowed: true };

    await this.prisma.$transaction([
      this.prisma.userSubjectFollow.delete({
        where: { userId_subjectId: { userId, subjectId: topicId } },
      }),
      this.prisma.subject.update({
        where: { id: topicId },
        data: { followerCount: { decrement: 1 } },
      }),
    ]);
    return { followed: false, alreadyUnfollowed: false };
  }

  async getOnboardingStatus(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { hasCompletedTopicOnboarding: true, role: true },
    });
    if (!u) throw new NotFoundException('Không tìm thấy user');
    return {
      completed: u.hasCompletedTopicOnboarding,
      // Correction A2: TEACHER/ADMIN never required to onboard.
      mustOnboard: u.role === 'STUDENT' && !u.hasCompletedTopicOnboarding,
    };
  }

  /**
   * 1-time onboarding: validate ≥3 ACTIVE topic ids → create follows + bump
   * counters + set user flag, all in one transaction so partial failure
   * leaves no inconsistent state.
   */
  async completeOnboarding(userId: string, dto: CompleteOnboardingDto) {
    const ids = Array.from(new Set(dto.subjectIds));
    if (ids.length < 3) {
      throw new BadRequestException('Phải chọn tối thiểu 3 chủ đề');
    }

    const topics = await this.prisma.subject.findMany({
      where: { id: { in: ids }, status: SubjectStatus.ACTIVE },
      select: { id: true },
    });
    if (topics.length !== ids.length) {
      throw new BadRequestException('Một hoặc nhiều chủ đề không hợp lệ');
    }

    const existing = await this.prisma.userSubjectFollow.findMany({
      where: { userId, subjectId: { in: ids } },
      select: { subjectId: true },
    });
    const existingSet = new Set(existing.map((e) => e.subjectId));
    const newIds = ids.filter((id) => !existingSet.has(id));

    // When re-running onboarding (existingSet covers all ids), skip the
    // empty createMany + skip the no-op increment loop. Just flip the flag.
    const writes: Prisma.PrismaPromise<unknown>[] = [];
    if (newIds.length > 0) {
      writes.push(
        this.prisma.userSubjectFollow.createMany({
          data: newIds.map((id) => ({ userId, subjectId: id })),
          skipDuplicates: true,
        }),
      );
      for (const topicId of newIds) {
        writes.push(
          this.prisma.subject.update({
            where: { id: topicId },
            data: { followerCount: { increment: 1 } },
          }),
        );
      }
    }
    writes.push(
      this.prisma.user.update({
        where: { id: userId },
        data: { hasCompletedTopicOnboarding: true },
      }),
    );
    await this.prisma.$transaction(writes);

    return {
      completed: true,
      followedCount: ids.length,
      newlyFollowed: newIds.length,
    };
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  /**
   * Common public select shape. Adds a `followers: { where userId, take 1 }`
   * sub-select when authed so we can derive `isFollowedByMe` per-row without
   * an extra round-trip.
   */
  private publicSelect(userId: string | null) {
    const base = {
      id: true,
      slug: true,
      name: true,
      description: true,
      imageUrl: true,
      iconCode: true,
      followerCount: true,
      status: true,
      categoryId: true,
      category: { select: { id: true, name: true } },
      createdAt: true,
    } satisfies Prisma.SubjectSelect;
    if (!userId) return base;
    return {
      ...base,
      followers: {
        where: { userId },
        take: 1,
        select: { userId: true },
      },
    } satisfies Prisma.SubjectSelect;
  }

  /**
   * Collapse the optional per-user `followers` sub-select into a clean
   * `isFollowedByMe` boolean. Untyped on purpose — the row's exact shape
   * depends on whether `publicSelect(userId)` was called with a userId or
   * not, and a single generic constraint can't express both cleanly.
   */
  private shape(row: Record<string, unknown>, userId: string | null) {
    const followers = row.followers;
    const isFollowedByMe = userId
      ? Array.isArray(followers) && followers.length > 0
      : false;
    const { followers: _drop, ...rest } = row;
    void _drop;
    return { ...rest, isFollowedByMe };
  }
}
