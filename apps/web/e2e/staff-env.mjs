// CI helper: reads create-staff output on stdin and exports the account to later steps as
// masked env (E2E_STAFF_*). The values are never echoed unmasked.
import { appendFileSync, readFileSync } from 'node:fs';

const text = readFileSync(0, 'utf8');
const email = /staff account ready:\s*(\S+)/.exec(text)?.[1];
const password = /password:\s*(\S+)/.exec(text)?.[1];
const otpauth = /(otpauth:\/\/\S+)/.exec(text)?.[1];
const secret = otpauth ? new URL(otpauth).searchParams.get('secret') : null;
if (!email || !password || !secret) {
  console.error('create-staff output not recognised');
  process.exit(1);
}
for (const v of [password, secret]) console.log(`::add-mask::${v}`);
appendFileSync(
  process.env.GITHUB_ENV,
  `E2E_STAFF_EMAIL=${email}\nE2E_STAFF_PASSWORD=${password}\nE2E_STAFF_TOTP_SECRET=${secret}\n`,
);
console.log(`staff account ready for the e2e run: ${email}`);
