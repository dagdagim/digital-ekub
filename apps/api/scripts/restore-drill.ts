/**
 * Backup restore drill (docs/15 §7 go-live checklist; run it at least monthly and before go-live).
 * Restores a backup into a scratch database next to the source, proves it is usable and complete,
 * and times every step so the measured restore time can be compared with the RTO.
 *
 *   pnpm --filter @digital-ekub/api restore:drill                 # fresh pg_dump of DATABASE_URL
 *   pnpm --filter @digital-ekub/api restore:drill --dump <file>   # restore an existing backup
 *   options: --target <db name> (default ekub_restore_drill), --keep (do not drop the copy)
 *
 * Checks on the restored copy:
 *   1. every migration of this release is recorded as applied;
 *   2. with a fresh dump: the row count of every table equals the source (run it while idle);
 *   3. the ledger integrity job (balances recomputed from entries, trial balance per book, …);
 *   4. the audit log hash chain verifies end to end.
 * The PostgreSQL tools come from PATH or PG_BIN. Credentials stay in PGPASSWORD for the child
 * processes and are never printed. Needs CREATEDB on the server; never point it at a primary
 * without that being the plan (use a replica or a restored snapshot server).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, AppConfigService } from '../src/config/config.service';
import { Clock } from '../src/common/time/clock';
import { PrismaService } from '../src/common/persistence/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { LedgerIntegrityService } from '../src/modules/ledger/application/integrity.service';
import { LedgerService } from '../src/modules/ledger/application/ledger.service';
import { SystemFlags } from '../src/modules/ledger/application/system-flags';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

interface Conn {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}

function parse(url: string): Conn {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port || '5432',
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
  };
}

function urlFor(database: string, original: string): string {
  const u = new URL(original);
  u.pathname = `/${database}`;
  return u.toString();
}

function tool(name: string): string {
  return process.env.PG_BIN ? join(process.env.PG_BIN, name) : name;
}

function run(name: string, args: string[], c: Conn): void {
  const res = spawnSync(tool(name), args, {
    env: { ...process.env, PGPASSWORD: c.password },
    stdio: ['ignore', 'inherit', 'pipe'],
    encoding: 'utf8',
  });
  if (res.error) throw new Error(`${name} could not start (${res.error.message}); set PG_BIN`);
  if (res.status !== 0)
    throw new Error(`${name} failed: ${(res.stderr ?? '').split(c.password).join('***').trim()}`);
}

async function timed<T>(label: string, times: Record<string, number>, fn: () => Promise<T> | T): Promise<T> {
  const t0 = Date.now();
  const out = await fn();
  times[label] = Date.now() - t0;
  return out;
}

async function withDb<T>(url: string, fn: (db: PrismaService) => Promise<T>): Promise<T> {
  const db = new PrismaService(new AppConfigService(loadConfig({ ...process.env, DATABASE_URL: url })));
  try {
    return await fn(db);
  } finally {
    await db.$disconnect();
  }
}

function tableCounts(url: string): Promise<Map<string, number>> {
  return withDb(url, async (db) => {
    const tables = await db.$queryRawUnsafe<Array<{ t: string }>>(
      `SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const counts = new Map<string, number>();
    for (const { t } of tables) {
      const rows = await db.$queryRawUnsafe<Array<{ n: string }>>(
        `SELECT count(*)::text AS n FROM public.${t}`,
      );
      counts.set(t, Number(rows[0]!.n));
    }
    return counts;
  });
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Environment provided by the platform.
  }
  const sourceUrl = process.env.DATABASE_URL ?? '';
  if (!sourceUrl) throw new Error('DATABASE_URL is not set');
  const source = parse(sourceUrl);
  const target = arg('target') ?? 'ekub_restore_drill';
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(target)) throw new Error('--target must be a plain database name');
  if (target === source.database) throw new Error('--target must differ from the source database');
  const targetUrl = urlFor(target, sourceUrl);
  const conn = ['-h', source.host, '-p', source.port, '-U', source.user];
  const times: Record<string, number> = {};
  const work = mkdtempSync(join(tmpdir(), 'ekub-drill-'));
  const given = arg('dump');
  const dump = given ?? join(work, 'source.dump');
  let failures = 0;
  const report = (ok: boolean, what: string, detail = '') => {
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`);
  };

  try {
    const sourceCounts = given ? null : await tableCounts(sourceUrl);
    if (!given) {
      await timed('dump', times, () =>
        run('pg_dump', [...conn, '-Fc', '-Z', '6', '-f', dump, source.database], source),
      );
    }
    console.log(
      `backup: ${given ? dump : 'fresh pg_dump'} (${(statSync(dump).size / 1024 / 1024).toFixed(1)} MiB)`,
    );

    await timed('restore', times, () => {
      run('dropdb', [...conn, '--if-exists', target], source);
      run('createdb', [...conn, target], source);
      run(
        'pg_restore',
        [...conn, '--no-owner', '--no-acl', '--exit-on-error', '-j', '4', '-d', target, dump],
        source,
      );
    });

    // 1. Migrations
    const migrations = readdirSync('prisma/migrations').filter((d) => /^\d+_/.test(d));
    const applied = await timed('checks:migrations', times, () =>
      withDb(targetUrl, async (db) => {
        const rows = await db.$queryRawUnsafe<Array<{ migration_name: string }>>(
          'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
        );
        return new Set(rows.map((x) => x.migration_name));
      }),
    );
    const missing = migrations.filter((m) => !applied.has(m));
    report(
      missing.length === 0,
      `all ${migrations.length} migrations applied`,
      missing.slice(0, 3).join(', '),
    );

    // 2. Completeness
    if (sourceCounts) {
      const restored = await timed('checks:counts', times, () => tableCounts(targetUrl));
      const diff = [...sourceCounts].filter(([t, n]) => restored.get(t) !== n).map(([t]) => t);
      const rows = [...restored.values()].reduce((a, b) => a + b, 0);
      report(
        diff.length === 0,
        `row counts match in ${sourceCounts.size} tables (${rows} rows)`,
        diff.slice(0, 5).join(', '),
      );
    } else {
      console.log('SKIP  row counts (an existing backup has no live source to compare with)');
    }

    // 3 and 4. Financial and audit integrity, with the application's own checks.
    await withDb(targetUrl, async (prisma) => {
      const integrity = new LedgerIntegrityService(
        prisma,
        new LedgerService(prisma, new Clock()),
        new SystemFlags(prisma),
      );
      const ledger = await timed('checks:ledger', times, () => integrity.run());
      report(
        ledger.ok,
        `ledger integrity over ${ledger.accountsChecked} accounts`,
        ledger.findings.map((f) => f.check).join(', '),
      );
      const broken = await timed('checks:audit', times, () => new AuditService(prisma).verifyChain());
      report(broken === null, 'audit hash chain verifies', broken === null ? '' : `breaks at id ${broken}`);
    });
  } finally {
    if (!flag('keep')) {
      try {
        run('dropdb', [...conn, '--if-exists', target], source);
      } catch (err) {
        console.error(`could not drop ${target}: ${err instanceof Error ? err.message : err}`);
      }
    }
    rmSync(work, { recursive: true, force: true });
  }

  const total = Object.values(times).reduce((a, b) => a + b, 0);
  console.log(
    `timings: ${Object.entries(times)
      .map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}s`)
      .join(', ')}; total ${(total / 1000).toFixed(1)}s`,
  );
  if (failures > 0) {
    console.error(`restore drill FAILED (${failures} check${failures > 1 ? 's' : ''})`);
    process.exit(1);
  }
  console.log('restore drill passed');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
