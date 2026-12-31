/**
 * The Telegram bot: linking with a one-time code from the app, what is due, payment screenshots
 * into the same confirmation flow as the app, and notifications to linked people. Telegram's
 * servers are replaced by a fake behind fetch.
 */
import { NotificationsService } from '../../src/modules/notifications/application/notifications.service';
import { NotificationDeliveryProcessor } from '../../src/modules/notifications/workers/delivery.processor';
import { realJpeg } from '../fixtures/files';
import { activeGroup, api } from '../helpers/finance';
import {
  bearer,
  createTestApp,
  RegisteredUser,
  resetRateLimits,
  TestApp,
  waitFor,
} from '../helpers/test-app';

const SECRET = 'webhook-secret-'.padEnd(48, 'x');
const BOT = 'digital_ekub_test_bot';

let t: TestApp;
const sent: Array<{
  chatId: string;
  text: string;
  buttons?: Array<Array<{ callback_data?: string; web_app?: { url: string } }>>;
}> = [];
const realFetch = globalThis.fetch;

beforeAll(async () => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith('https://api.telegram.org/')) return realFetch(input, init);
    if (url.includes('/file/bot')) return new Response(new Uint8Array(realJpeg({ exif: 'tg' })));
    const method = url.split('/').pop();
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (method === 'getFile') {
      return Response.json({ ok: true, result: { file_path: 'photos/file_1.jpg', file_size: 400 } });
    }
    if (method === 'sendMessage') {
      sent.push({
        chatId: String(body.chat_id),
        text: body.text,
        buttons: body.reply_markup?.inline_keyboard,
      });
    }
    return Response.json({ ok: true, result: { message_id: sent.length } });
  });
  t = await createTestApp({
    TELEGRAM_BOT_TOKEN: `123456789:${'A'.repeat(35)}`,
    TELEGRAM_BOT_USERNAME: BOT,
    TELEGRAM_WEBHOOK_SECRET: SECRET,
    APP_PUBLIC_URL: 'https://web.example.et',
  });
});
afterAll(async () => {
  await t.close();
  jest.restoreAllMocks();
});
beforeEach(async () => {
  await resetRateLimits(t);
  sent.length = 0;
});

let updateId = 1;
function hook(update: Record<string, unknown>, secret = SECRET) {
  return t.http
    .post(api('/telegram/webhook'))
    .set('X-Telegram-Bot-Api-Secret-Token', secret)
    .send({ update_id: updateId++, ...update });
}
const text = (chatId: number, body: string, type = 'private') =>
  hook({
    message: {
      message_id: updateId,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type },
      from: { id: chatId, username: 'abebe_k' },
      text: body,
    },
  });
const lastTo = (chatId: number) => sent.filter((m) => m.chatId === String(chatId)).pop();

async function linkCode(u: RegisteredUser): Promise<string> {
  const res = await t.http.post(api('/users/me/telegram/link')).set(bearer(u.accessToken)).expect(200);
  expect(res.body.url).toMatch(new RegExp(`^https://t\\.me/${BOT}\\?start=[A-Za-z0-9_-]{30,}$`));
  return decodeURIComponent(res.body.url.split('start=')[1]);
}

describe('Telegram bot', () => {
  it('links with a one-time code from the app, and only with the webhook secret', async () => {
    const g = await activeGroup(t);
    const name = (await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } })).name;
    const member = g.members[1]!;
    const before = await t.http.get(api('/users/me/telegram')).set(bearer(member.accessToken)).expect(200);
    expect(before.body).toEqual({
      available: true,
      botUsername: BOT,
      linked: false,
      username: null,
      linkedAt: null,
    });

    // A first /start greets and offers the website as a Telegram mini app.
    await hook({
      message: {
        message_id: updateId,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 5003, type: 'private' },
        from: { id: 5003, language_code: 'en' },
        text: '/start',
      },
    }).expect(200);
    expect(lastTo(5003)?.text).toContain('Connect Telegram');
    expect(lastTo(5003)?.buttons).toEqual([
      [{ text: 'Open Digital Ekub', web_app: { url: 'https://web.example.et' } }],
    ]);

    const code = await linkCode(member);
    expect((await hook({}, 'wrong'.padEnd(48, 'x'))).status).toBe(401);
    await text(5001, `/start ${code}`).expect(200);
    expect(lastTo(5001)!.text).toMatch(/Linked|ተገናኝቷል|walqabateera/);
    const after = await t.http.get(api('/users/me/telegram')).set(bearer(member.accessToken)).expect(200);
    expect(after.body).toMatchObject({ linked: true, username: 'abebe_k' });

    // A code works once; a stranger's chat cannot reuse it.
    await text(5002, `/start ${code}`).expect(200);
    expect(lastTo(5002)!.text).toMatch(/expired|ጊዜው|yeroon/);
    expect(await t.prisma.telegramLink.count({ where: { userId: member.userId } })).toBe(1);

    // Group chats are ignored: payments are private.
    sent.length = 0;
    await text(-100123, '/next', 'group').expect(200);
    expect(sent).toEqual([]);

    // /next lists what is due.
    await text(5001, '/next').expect(200);
    expect(lastTo(5001)!.text).toContain(name);
  });

  it('a payment screenshot sent to the bot goes to the receiver for confirmation, like the app', async () => {
    const g = await activeGroup(t);
    const name = (await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } })).name;
    const member = g.members[2]!;
    const code = await linkCode(member);
    await text(6001, `/start ${code}`).expect(200);

    await hook({
      message: {
        message_id: 99,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 6001, type: 'private' },
        photo: [
          { file_id: 'small', width: 90, height: 160 },
          { file_id: 'large', width: 720, height: 1280 },
        ],
      },
    }).expect(200);
    const ask = lastTo(6001)!;
    const methods = ask.buttons!.flat().map((b) => b.callback_data);
    expect(methods).toEqual(expect.arrayContaining(['m:TELEBIRR', 'm:CBE_BIRR', 'm:MPESA_ET', 'm:BANK:CBE']));
    const evidence = await t.prisma.fileObject.findFirstOrThrow({
      where: { ownerId: member.userId, purpose: 'ATTESTATION_EVIDENCE' },
      orderBy: { createdAt: 'desc' },
    });
    expect(evidence.scanStatus).toBe('CLEAN');

    await hook({
      callback_query: {
        id: 'cb1',
        data: 'm:TELEBIRR',
        from: { id: 6001 },
        message: { chat: { id: 6001, type: 'private' } },
      },
    }).expect(200);
    expect(lastTo(6001)!.text).toContain(name);
    const record = await t.prisma.contribution.findFirstOrThrow({
      where: { payerUserId: member.userId },
      orderBy: { createdAt: 'desc' },
    });
    expect(record).toMatchObject({
      status: 'PENDING_ATTESTATION',
      providerCode: 'TELEBIRR',
      evidenceFileId: evidence.id,
    });
    // A stale tap later does nothing.
    await hook({
      callback_query: {
        id: 'cb2',
        data: 'm:TELEBIRR',
        from: { id: 6001 },
        message: { chat: { id: 6001, type: 'private' } },
      },
    }).expect(200);
    expect(await t.prisma.contribution.count({ where: { payerUserId: member.userId } })).toBe(1);
  });

  it('sends reminders to linked people only, and /unlink stops them', async () => {
    const g = await activeGroup(t);
    const name = (await t.prisma.ekubGroup.findUniqueOrThrow({ where: { id: g.id } })).name;
    const [, linked, other] = g.members;
    // The start sends "round 1 opened" from the outbox a moment later; let it go out before the
    // link, so only the reminder below can reach Telegram.
    await waitFor(async () =>
      (await t.prisma.notification.count({
        where: { userId: linked!.userId, templateKey: 'ROUND_OPENED' },
      })) > 0
        ? true
        : null,
    );
    await text(7001, `/start ${await linkCode(linked!)}`).expect(200);
    const notify = (userId: string) =>
      t.app.get(NotificationsService).notify({
        userId,
        template: 'CONTRIBUTION_DUE_TODAY',
        vars: () => ({ groupName: name, amount: '1,000.00 ETB', dueDate: 'today 18:00' }),
        dedupeKey: `tg-test:${userId}`,
        urgent: true,
      });
    await notify(linked!.userId);
    await notify(other!.userId);
    const row = await t.prisma.notification.findFirstOrThrow({
      where: { userId: linked!.userId, channel: 'TELEGRAM', dedupeKey: `tg-test:${linked!.userId}` },
    });
    expect(await t.prisma.notification.count({ where: { userId: other!.userId, channel: 'TELEGRAM' } })).toBe(
      0,
    );
    // The delivery worker may already have sent it; running the step again changes nothing.
    await t.app
      .get(NotificationDeliveryProcessor)
      .process({ data: { notificationId: row.id }, attemptsMade: 0, opts: { attempts: 5 } } as never);
    await waitFor(async () =>
      (await t.prisma.notification.findUniqueOrThrow({ where: { id: row.id } })).status === 'SENT'
        ? true
        : null,
    );
    expect(sent.filter((m) => m.chatId === '7001' && m.text.includes(name))).toHaveLength(1);

    await text(7001, '/unlink').expect(200);
    expect(await t.prisma.telegramLink.count({ where: { userId: linked!.userId } })).toBe(0);
    await t.http
      .get(api('/users/me/telegram'))
      .set(bearer(linked!.accessToken))
      .expect(200)
      .then((r) => {
        expect(r.body.linked).toBe(false);
      });
  });
});
