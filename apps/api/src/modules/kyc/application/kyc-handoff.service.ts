import { Injectable } from '@nestjs/common';
import type { DocumentType, KycHandoff } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { randomToken, sha256Hex } from '../../../common/security/crypto';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { FilesService } from '../../files/application/files.service';
import { CARD_DOCUMENTS, FACE_PHOTOS } from '../domain/requirements';

/** The QR is good for 10 minutes; once a phone connects it has 20 minutes to take the photos. */
const WAIT_MINUTES = 10;
const PHONE_MINUTES = 20;

/** Photos a phone may take in a handoff. */
export const HANDOFF_PHOTOS: DocumentType[] = [
  'FAYDA_NATIONAL_ID',
  'PASSPORT',
  'KEBELE_ID',
  'DRIVING_LICENSE',
  'ID_BACK',
  ...FACE_PHOTOS,
];

/**
 * Computer → phone handoff for the KYC photos: the computer shows a QR with a one-time code; the
 * first phone that opens it gets a device key (only hashes of both are stored) and takes the ID
 * and face photos, which are uploaded and scanned like any KYC file of that user. The computer
 * then submits the verification with those photos and the FAN typed on the computer.
 */
@Injectable()
export class KycHandoffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  // ---------------------------------------------------------------- computer (signed in)

  async start(principal: Principal, client: ClientInfo) {
    const now = this.clock.now();
    const token = randomToken(32);
    const handoff = await this.prisma.inTransaction(async (tx) => {
      await tx.kycHandoff.updateMany({
        where: { userId: principal.userId, status: { in: ['WAITING', 'CONNECTED'] } },
        data: { status: 'CANCELLED' },
      });
      const row = await tx.kycHandoff.create({
        data: {
          userId: principal.userId,
          tokenHash: sha256Hex(token),
          expiresAt: new Date(now.getTime() + WAIT_MINUTES * 60_000),
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'kyc.handoff_started',
        resourceType: 'kyc_handoff',
        resourceId: row.id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return row;
    });
    return { ...view(handoff, now), token };
  }

  async get(principal: Principal, id: string) {
    const h = await this.prisma.kycHandoff.findUnique({ where: { id } });
    if (!h || h.userId !== principal.userId) throw new AppError('NOT_FOUND');
    return view(h, this.clock.now());
  }

  async cancel(principal: Principal, id: string) {
    const h = await this.prisma.kycHandoff.findUnique({ where: { id } });
    if (!h || h.userId !== principal.userId) throw new AppError('NOT_FOUND');
    if (h.status === 'WAITING' || h.status === 'CONNECTED') {
      await this.prisma.kycHandoff.update({ where: { id }, data: { status: 'CANCELLED' } });
    }
    return this.get(principal, id);
  }

  // ---------------------------------------------------------------- phone (holds the code)

  /** The first phone to open the QR gets the device key; any other is refused. */
  async connect(token: string, client: ClientInfo) {
    const now = this.clock.now();
    const deviceKey = randomToken(32);
    const h = await this.prisma.inTransaction(async (tx) => {
      const found = await tx.kycHandoff.findUnique({ where: { tokenHash: sha256Hex(token) } });
      if (
        !found ||
        found.status === 'EXPIRED' ||
        found.status === 'CANCELLED' ||
        found.status === 'COMPLETED'
      ) {
        throw new AppError('HANDOFF_NOT_AVAILABLE');
      }
      if (found.expiresAt <= now) {
        await tx.kycHandoff.update({ where: { id: found.id }, data: { status: 'EXPIRED' } });
        throw new AppError('HANDOFF_NOT_AVAILABLE');
      }
      const claimed = await tx.kycHandoff.updateMany({
        where: { id: found.id, status: 'WAITING' },
        data: {
          status: 'CONNECTED',
          deviceKeyHash: sha256Hex(deviceKey),
          deviceInfo: client.userAgent?.slice(0, 300) ?? null,
          connectedAt: now,
          expiresAt: new Date(now.getTime() + PHONE_MINUTES * 60_000),
        },
      });
      if (claimed.count !== 1) throw new AppError('HANDOFF_IN_USE');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: found.userId,
        action: 'kyc.handoff_connected',
        resourceType: 'kyc_handoff',
        resourceId: found.id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return tx.kycHandoff.findUniqueOrThrow({ where: { id: found.id } });
    });
    return { ...view(h, now), deviceKey };
  }

  async uploadIntent(
    id: string,
    deviceKey: string,
    input: { type: DocumentType; contentType: string; sizeBytes: number; sha256: string },
  ) {
    const h = await this.phone(id, deviceKey);
    if (!HANDOFF_PHOTOS.includes(input.type)) {
      throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'type', code: 'NOT_A_PHOTO' }]);
    }
    return this.files.createUploadIntent(asUser(h.userId), {
      purpose: 'KYC_DOCUMENT',
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      sha256: input.sha256,
    });
  }

  /** The upload finished: queue its scan and remember which photo it is. */
  async addPhoto(id: string, deviceKey: string, type: DocumentType, fileId: string) {
    const h = await this.phone(id, deviceKey);
    if (!HANDOFF_PHOTOS.includes(type)) {
      throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'type', code: 'NOT_A_PHOTO' }]);
    }
    const file = await this.files.finalize(asUser(h.userId), fileId);
    if (file.purpose !== 'KYC_DOCUMENT') throw new AppError('NOT_FOUND');
    const files = { ...(h.files as Record<string, string>), [type]: fileId };
    const updated = await this.prisma.kycHandoff.update({ where: { id }, data: { files } });
    return view(updated, this.clock.now());
  }

  /** All photos taken: the computer can submit. */
  async complete(id: string, deviceKey: string) {
    const h = await this.phone(id, deviceKey);
    const missing = missingPhotos(h.files as Record<string, string>);
    if (missing.length) {
      throw new AppError('VALIDATION_FAILED', 'Some photos are still missing', { missing }, [
        { field: 'files', code: 'PHOTOS_MISSING' },
      ]);
    }
    const done = await this.prisma.kycHandoff.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: this.clock.now() },
    });
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: h.userId,
      action: 'kyc.handoff_completed',
      resourceType: 'kyc_handoff',
      resourceId: id,
      outcome: 'SUCCESS',
      changes: { photos: Object.keys(h.files as Record<string, string>) },
    });
    return view(done, this.clock.now());
  }

  /** The phone's key must match, and the handoff must still be open. */
  private async phone(id: string, deviceKey: string): Promise<KycHandoff> {
    const h = await this.prisma.kycHandoff.findUnique({ where: { id } });
    if (!h || !h.deviceKeyHash || h.deviceKeyHash !== sha256Hex(deviceKey)) throw new AppError('NOT_FOUND');
    if (h.status !== 'CONNECTED') throw new AppError('HANDOFF_NOT_AVAILABLE');
    if (h.expiresAt <= this.clock.now()) {
      await this.prisma.kycHandoff.update({ where: { id }, data: { status: 'EXPIRED' } });
      throw new AppError('HANDOFF_NOT_AVAILABLE');
    }
    return h;
  }
}

/** Uploads made through a handoff belong to the handoff's user, for KYC only. */
function asUser(userId: string): Principal {
  return { userId, sessionId: 'kyc-handoff', kind: 'CUSTOMER', audience: 'APP' } as Principal;
}

/** One ID front, its back if it is a card, and the three face photos. */
export function missingPhotos(files: Record<string, string>): string[] {
  const missing: string[] = [];
  const front = ['FAYDA_NATIONAL_ID', 'PASSPORT', 'KEBELE_ID', 'DRIVING_LICENSE'].find((t) => files[t]);
  if (!front) missing.push('ID_FRONT');
  else if (CARD_DOCUMENTS.includes(front as DocumentType) && !files.ID_BACK) missing.push('ID_BACK');
  for (const f of FACE_PHOTOS) if (!files[f]) missing.push(f);
  return missing;
}

function view(h: KycHandoff, now: Date) {
  const files = h.files as Record<string, string>;
  const open = h.status === 'WAITING' || h.status === 'CONNECTED';
  return {
    id: h.id,
    status: open && h.expiresAt <= now ? 'EXPIRED' : h.status,
    files,
    missing: missingPhotos(files),
    expiresAt: h.expiresAt,
    connectedAt: h.connectedAt,
    completedAt: h.completedAt,
  };
}
