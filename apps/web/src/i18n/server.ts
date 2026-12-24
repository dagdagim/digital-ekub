import { cookies, headers } from 'next/headers';
import { LANG_COOKIE, pickLocale, type Locale } from './locale';
import { translate, type Vars } from './translate';

/** The request's language, for server components (the same choice as the root layout). */
export async function serverLocale(): Promise<Locale> {
  return pickLocale((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get('accept-language'));
}

/** t() for a server component. */
export async function serverT(): Promise<(text: string, vars?: Vars) => string> {
  const locale = await serverLocale();
  return (text, vars) => translate(locale, text, vars);
}
