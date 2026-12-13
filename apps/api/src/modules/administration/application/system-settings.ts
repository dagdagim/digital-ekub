import { Injectable } from '@nestjs/common';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { CONFIG_KEYS, ConfigKey, ConfigValue, configDef } from '../domain/config-registry';

/** Typed reads of runtime configuration; an invalid or missing row falls back to the default. */
@Injectable()
export class SystemSettings {
  constructor(private readonly prisma: PrismaService) {}

  async get<K extends ConfigKey>(key: K, db: Tx | PrismaService = this.prisma): Promise<ConfigValue<K>> {
    const def = configDef(key)!;
    const row = await db.systemConfig.findUnique({ where: { key } });
    if (!row) return CONFIG_KEYS[key].defaultValue as ConfigValue<K>;
    const parsed = def.schema.safeParse(row.value);
    return (parsed.success ? parsed.data : def.defaultValue) as ConfigValue<K>;
  }
}
