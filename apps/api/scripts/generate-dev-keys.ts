/**
 * Creates local development secrets in SECRETS_DIR (default .secrets/):
 *   jwt-es256.pem  ES256 (P-256) private key, PKCS#8
 *   hmac-pepper    48 random bytes, base64url
 *   field-key      32 random bytes, base64 (AES-256-GCM)
 * Existing files are kept unless --force is given. Never use these outside local/test.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(process.env.SECRETS_DIR ?? '.secrets');
const force = process.argv.includes('--force');
mkdirSync(dir, { recursive: true, mode: 0o700 });

function write(name: string, content: string): void {
  const path = join(dir, name);
  if (existsSync(path) && !force) {
    console.log(`kept      ${path}`);
    return;
  }
  writeFileSync(path, content, { mode: 0o600 });
  console.log(`generated ${path}`);
}

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
write('jwt-es256.pem', privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
write('hmac-pepper', randomBytes(48).toString('base64url'));
write('field-key', randomBytes(32).toString('base64'));
