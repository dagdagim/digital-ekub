import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';

const CACHE_TTL_SECONDS = 60;

/** Resolves a user's effective platform permissions (active, unexpired role grants). */
@Injectable()
export class PermissionService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {}

  async permissionsOf(userId: string): Promise<Set<string>> {
    const key = `perm:${userId}`;
    const cached = await this.redis.get(key);
    if (cached !== null) return new Set(JSON.parse(cached) as string[]);

    const now = new Date();
    const rows = await this.prisma.rolePermission.findMany({
      where: {
        role: {
          users: { some: { userId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } },
        },
      },
      select: { permission: { select: { key: true } } },
    });
    const keys = [...new Set(rows.map((r) => r.permission.key))].sort();
    await this.redis.set(key, JSON.stringify(keys), 'EX', CACHE_TTL_SECONDS);
    return new Set(keys);
  }

  async roleKeysOf(userId: string): Promise<string[]> {
    const now = new Date();
    const grants = await this.prisma.userRole.findMany({
      where: { userId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      select: { role: { select: { key: true } } },
    });
    return grants.map((g) => g.role.key).sort();
  }

  /** Must be called after any role grant/revocation for the user. */
  async invalidate(userId: string): Promise<void> {
    await this.redis.del(`perm:${userId}`);
  }
}
