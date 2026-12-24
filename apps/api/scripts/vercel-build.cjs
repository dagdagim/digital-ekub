/* eslint-disable */
// Vercel build for the API (DEPLOY_TARGET=vercel). Steps:
//  1. prisma generate (engine for Vercel's Linux, which is also the build machine)
//  2. prisma migrate deploy, on the direct (non-pooled) connection when one is given
//  3. nest build -> dist/ (tsc keeps the decorator metadata Nest's injection needs)
//  4. an empty static folder, so the build output never contains source files
// Migrations run only for the production deployment unless MIGRATE_ON_PREVIEW=true.
const { execSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const run = (cmd, env = {}) => execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } });

run('npx prisma generate');

const isProduction = process.env.VERCEL_ENV === 'production';
if (isProduction || process.env.MIGRATE_ON_PREVIEW === 'true') {
  // Neon via the Vercel marketplace names its direct connection DATABASE_URL_UNPOOLED.
  const url =
    process.env.DATABASE_DIRECT_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL (or DATABASE_DIRECT_URL) is required to migrate');
  run('npx prisma migrate deploy', { DATABASE_URL: url });
} else {
  console.log(`Skipping migrations for VERCEL_ENV=${process.env.VERCEL_ENV ?? 'unset'}`);
}

run('npx nest build');

const out = join(__dirname, '..', 'public');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
