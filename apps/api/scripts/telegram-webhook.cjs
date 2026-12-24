#!/usr/bin/env node
/**
 * Points the Telegram bot at the API's webhook. Run once after the bot token is set:
 *
 *   TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… node scripts/telegram-webhook.cjs https://digital-ekub-api.vercel.app
 *
 * The same TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME and TELEGRAM_WEBHOOK_SECRET must be set on
 * the API. Neither secret is printed.
 */
const base = process.argv[2];
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

if (!base || !/^https:\/\//.test(base) || !token || !secret) {
  console.error(
    'usage: TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… node scripts/telegram-webhook.cjs https://<api host>',
  );
  process.exit(2);
}

const url = `${base.replace(/\/+$/, '')}/api/v1/telegram/webhook`;

(async () => {
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url, secret_token: secret, allowed_updates: ['message', 'callback_query'] }),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) {
    console.error(`Telegram refused the webhook: ${json.description ?? res.status}`);
    process.exit(1);
  }
  const me = await fetch(`https://api.telegram.org/bot${token}/getMe`).then((r) => r.json());
  console.log(`Webhook set to ${url} for @${me.result?.username ?? 'the bot'}.`);
})().catch((err) => {
  console.error(`Could not reach Telegram: ${err.name}`);
  process.exit(1);
});
