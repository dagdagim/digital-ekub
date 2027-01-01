import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { FilePurpose, type FileObject } from '@prisma/client';
import { Queue } from 'bullmq';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { randomToken, sha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { inspectAndSanitize, isAllowedContentType, RejectReason } from '../domain/file-inspection';
import { readViewToken, signViewToken, viewTokenKey } from '../domain/view-token';
import { MALWARE_SCANNER, MalwareScanner } from '../infrastructure/malware-scanner';
import { OBJECT_STORAGE, ObjectStorage } from '../infrastructure/object-storage';

/** Purposes a customer may upload directly. Receipts/exports are generated server-side. */
export const CUSTOMER_UPLOAD_PURPOSES = [
  FilePurpose.KYC_DOCUMENT,
  FilePurpose.DISPUTE_EVIDENCE,
  FilePurpose.ATTESTATION_EVIDENCE,
  FilePurpose.SIGNATURE,
] as const;
export type CustomerUploadPurpose = (typeof CUSTOMER_UPLOAD_PURPOSES)[number];

/** Receipts and evidence, which banks and wallets often give as PDFs. */
const PDF_RECEIPT_PURPOSES: readonly FilePurpose[] = [
  FilePurpose.ATTESTATION_EVIDENCE,
  FilePurpose.DISPUTE_EVIDENCE,
];

/** ID photos and face scans: sealed by the API before storage, opened only for permitted staff. */
const SEALED_PURPOSES: readonly FilePurpose[] = [FilePurpose.KYC_DOCUMENT];

const fileAad = (fileId: string) => `file:${fileId}`;

const UPLOAD_URL_TTL_SECONDS = 300;
const DOWNLOAD_URL_TTL_SECONDS = 60;

export interface UploadIntentInput {
  purpose: CustomerUploadPurpose;
  contentType: string;
  sizeBytes: number;
  sha256: string;
}

export interface FileView {
  id: string;
  purpose: FilePurpose;
  contentType: string;
  sizeBytes: number;
  scanStatus: string;
  /** Why a REJECTED file was refused, so the customer is told what to send instead. */
  rejectReason: RejectReason | null;
  createdAt: Date;
}

export interface ScanJob {
  fileId: string;
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger('Files');
  private readonly viewKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(MALWARE_SCANNER) private readonly scanner: MalwareScanner,
    @InjectQueue(Queues.FILES) private readonly queue: Queue<ScanJob>,
    private readonly cipher: FieldCipher,
  ) {
    this.viewKey = viewTokenKey(config.fieldEncryptionKey);
  }

  async createUploadIntent(principal: Principal, input: UploadIntentInput) {
    if (!isAllowedContentType(input.contentType)) {
      throw new AppError('VALIDATION_FAILED', 'Unsupported file type', {}, [
        { field: 'contentType', code: 'UNSUPPORTED' },
      ]);
    }
    // Without an antivirus engine (MALWARE_SCANNER=strict) an identity document is a photo, not
    // a PDF. A payment receipt or dispute evidence may be the PDF a bank or wallet gives out: the
    // inspection refuses any with scripts, actions, attached files or hidden archives, and staff
    // only ever download it. Staff uploads are unaffected.
    if (
      this.config.get('MALWARE_SCANNER') === 'strict' &&
      input.contentType === 'application/pdf' &&
      principal.kind !== 'STAFF' &&
      !PDF_RECEIPT_PURPOSES.includes(input.purpose)
    ) {
      throw new AppError('VALIDATION_FAILED', 'Please upload a photo (JPEG or PNG) instead of a PDF', {}, [
        { field: 'contentType', code: 'PDF_NOT_ACCEPTED' },
      ]);
    }
    // A drawn signature is a small PNG; it is embedded in the signed agreement PDF.
    if (
      input.purpose === FilePurpose.SIGNATURE &&
      (input.contentType !== 'image/png' || input.sizeBytes > 1024 * 1024)
    ) {
      throw new AppError('VALIDATION_FAILED', 'A signature is a PNG image under 1 MB', {}, [
        { field: 'contentType', code: 'SIGNATURE_PNG_ONLY' },
      ]);
    }
    if (input.sizeBytes > this.config.get('FILE_MAX_BYTES')) {
      throw new AppError(
        'VALIDATION_FAILED',
        'File too large',
        { maxBytes: this.config.get('FILE_MAX_BYTES') },
        [{ field: 'sizeBytes', code: 'TOO_LARGE' }],
      );
    }
    const now = this.clock.now();
    // Random, never user-supplied, partitioned by purpose and month for lifecycle rules.
    const objectKey = `${input.purpose.toLowerCase()}/${now.toISOString().slice(0, 7)}/${randomToken(24)}`;
    const file = await this.prisma.fileObject.create({
      data: {
        ownerId: principal.userId,
        purpose: input.purpose,
        bucket: this.storage.bucketName('quarantine'),
        objectKey,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        sha256: input.sha256.toLowerCase(),
      },
    });
    const upload = await this.storage.presignUpload({
      bucket: 'quarantine',
      key: objectKey,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      sha256Hex: file.sha256,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
    return {
      fileId: file.id,
      uploadUrl: upload.url,
      uploadHeaders: upload.headers,
      expiresAt: upload.expiresAt,
    };
  }

  /**
   * A file the server received for a customer (a payment screenshot sent to the Telegram bot):
   * stored in quarantine and put through the same checks, scan and sanitising as an app upload,
   * then returned with its verdict. Only JPEG and PNG photos.
   */
  async ingestForUser(
    ownerId: string,
    purpose: CustomerUploadPurpose,
    body: Buffer,
    contentType: 'image/jpeg' | 'image/png',
  ): Promise<FileObject> {
    if (body.length === 0 || body.length > this.config.get('FILE_MAX_BYTES')) {
      throw new AppError('VALIDATION_FAILED', 'File too large', {}, [{ field: 'file', code: 'TOO_LARGE' }]);
    }
    const objectKey = `${purpose.toLowerCase()}/${this.clock.now().toISOString().slice(0, 7)}/${randomToken(24)}`;
    const file = await this.prisma.fileObject.create({
      data: {
        ownerId,
        purpose,
        bucket: this.storage.bucketName('quarantine'),
        objectKey,
        contentType,
        sizeBytes: body.length,
        sha256: sha256Hex(body),
      },
    });
    await this.storage.write('quarantine', objectKey, body, contentType);
    await this.scan(file.id);
    return this.prisma.fileObject.findUniqueOrThrow({ where: { id: file.id } });
  }

  /** Client finished the PUT: queue the scan. Idempotent. */
  async finalize(principal: Principal, fileId: string): Promise<FileView> {
    const file = await this.ownedFile(principal.userId, fileId);
    if (file.scanStatus !== 'PENDING') return view(file);
    const head = await this.storage.head('quarantine', file.objectKey);
    if (!head) throw new AppError('FILE_NOT_READY', 'Upload not received yet');
    await this.queue.add('scan-upload', { fileId: file.id }, { jobId: `scan-${file.id}`, attempts: 5 });
    return view(file);
  }

  async get(principal: Principal, fileId: string): Promise<FileView> {
    return view(await this.ownedFile(principal.userId, fileId));
  }

  /**
   * Used by KYC/disputes: every file must be the caller's, CLEAN and of the given purpose.
   * Any other state is reported as FILE_NOT_READY without revealing whose file it is.
   */
  async requireClean(
    tx: Tx,
    ownerId: string,
    fileIds: string[],
    purpose: FilePurpose,
  ): Promise<FileObject[]> {
    const files = await tx.fileObject.findMany({ where: { id: { in: fileIds } } });
    for (const id of fileIds) {
      const f = files.find((x) => x.id === id);
      if (!f || f.ownerId !== ownerId || f.purpose !== purpose || f.scanStatus !== 'CLEAN' || f.purgedAt) {
        throw new AppError('FILE_NOT_READY', undefined, { fileId: id });
      }
    }
    return files;
  }

  /** 60-second attachment download for a CLEAN private object. */
  async downloadUrl(file: FileObject, filename: string): Promise<{ url: string; expiresAt: Date }> {
    if (file.scanStatus !== 'CLEAN' || file.purgedAt || file.bucket !== this.storage.bucketName('private')) {
      throw new AppError('FILE_NOT_READY');
    }
    // A sealed object is ciphertext: storage cannot serve it, only openSealed can.
    if (file.encrypted) throw new AppError('FILE_NOT_READY');
    const url = await this.storage.presignDownload('private', file.objectKey, {
      expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
      filename,
      contentType: file.contentType,
    });
    return { url, expiresAt: new Date(this.clock.now().getTime() + DOWNLOAD_URL_TTL_SECONDS * 1000) };
  }

  /**
   * The bytes of a CLEAN private file, decrypted when it is sealed. For documents the API builds
   * itself (such as a signed agreement), and for showing a payment screenshot to someone who may
   * already download it; callers check access and audit.
   */
  async readForDocument(file: FileObject, maxBytes: number): Promise<Buffer> {
    if (file.scanStatus !== 'CLEAN' || file.purgedAt || file.bucket !== this.storage.bucketName('private')) {
      throw new AppError('FILE_NOT_READY');
    }
    if (!file.encrypted) return this.storage.read('private', file.objectKey, maxBytes);
    const sealed = await this.storage.read('private', file.objectKey, file.sizeBytes + 64);
    return Buffer.from(this.cipher.decryptBytes(sealed, fileAad(file.id)));
  }

  /**
   * 60-second link for one staff member to look at a file. Sealed files (ID photos, face scans)
   * get a signed path the staff portal opens through its own proxy, so the request carries the
   * staff session; anything else gets the usual storage link.
   */
  async staffViewUrl(
    staffId: string,
    file: FileObject,
    filename: string,
  ): Promise<{ url: string; expiresAt: Date }> {
    if (!file.encrypted) return this.downloadUrl(file, filename);
    if (file.scanStatus !== 'CLEAN' || file.purgedAt) throw new AppError('FILE_NOT_READY');
    const expiresAt = new Date(this.clock.now().getTime() + DOWNLOAD_URL_TTL_SECONDS * 1000);
    const token = signViewToken(this.viewKey, {
      f: file.id,
      s: staffId,
      e: Math.floor(expiresAt.getTime() / 1000),
      n: filename,
    });
    return { url: `/api/v1/admin/kyc-files/${token}`, expiresAt };
  }

  /**
   * Decrypts a sealed file for the staff member its link was issued to. Wrong, expired or
   * someone else's links all look the same (NOT_FOUND). Every opening is audited.
   */
  async openSealed(
    staffId: string,
    token: string,
    client: ClientInfo,
  ): Promise<{ body: Buffer; contentType: string; filename: string }> {
    const claims = readViewToken(this.viewKey, token, Math.floor(this.clock.now().getTime() / 1000));
    if (!claims || claims.s !== staffId) throw new AppError('NOT_FOUND');
    const file = await this.prisma.fileObject.findUnique({ where: { id: claims.f } });
    if (!file || !file.encrypted || file.scanStatus !== 'CLEAN' || file.purgedAt)
      throw new AppError('NOT_FOUND');
    const sealed = await this.storage.read('private', file.objectKey, file.sizeBytes + 64);
    const body = this.cipher.decryptBytes(sealed, fileAad(file.id));
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'file.viewed',
      resourceType: 'file',
      resourceId: file.id,
      outcome: 'SUCCESS',
      ...clientAudit(client),
    });
    return { body, contentType: file.contentType, filename: claims.n };
  }

  /**
   * Worker step: verify size and hash, inspect structure, scan, then move the sanitised object
   * to the private bucket. Rejected uploads are deleted and can never be downloaded.
   */
  async scan(fileId: string): Promise<'CLEAN' | 'REJECTED' | 'SKIPPED'> {
    const file = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!file || file.scanStatus !== 'PENDING') return 'SKIPPED';
    const max = this.config.get('FILE_MAX_BYTES');
    const head = await this.storage.head('quarantine', file.objectKey);
    if (!head) return this.reject(file, 'SIZE_MISMATCH');
    if (head.sizeBytes > max) return this.reject(file, 'TOO_LARGE');
    if (head.sizeBytes !== file.sizeBytes) return this.reject(file, 'SIZE_MISMATCH');
    const body = await this.storage.read('quarantine', file.objectKey, max);
    if (body.length !== file.sizeBytes) return this.reject(file, 'SIZE_MISMATCH');
    if (sha256Hex(body) !== file.sha256) return this.reject(file, 'HASH_MISMATCH');
    if (!isAllowedContentType(file.contentType)) return this.reject(file, 'TYPE_MISMATCH');
    const inspected = inspectAndSanitize(body, file.contentType);
    if (!inspected.ok) return this.reject(file, inspected.reason);

    // Unavailable scanner throws → job retried; never treated as clean.
    const verdict = await this.scanner.scan(body);
    if (!verdict.clean) return this.reject(file, 'MALWARE', verdict.signature);

    const seal = SEALED_PURPOSES.includes(file.purpose);
    if (seal) {
      const sealed = this.cipher.encryptBytes(inspected.sanitized, fileAad(file.id));
      await this.storage.write('private', file.objectKey, Buffer.from(sealed), 'application/octet-stream');
    } else {
      await this.storage.write('private', file.objectKey, inspected.sanitized, inspected.contentType);
    }
    await this.prisma.inTransaction(async (tx) => {
      const updated = await tx.fileObject.updateMany({
        where: { id: file.id, scanStatus: 'PENDING' },
        data: {
          scanStatus: 'CLEAN',
          // A JPEG saved as .png (or the reverse) is kept as what it really is.
          contentType: inspected.contentType,
          encrypted: seal,
          bucket: this.storage.bucketName('private'),
          sizeBytes: inspected.sanitized.length,
          sha256: sha256Hex(inspected.sanitized),
        },
      });
      if (updated.count === 1) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          action: 'file.scan_clean',
          resourceType: 'file',
          resourceId: file.id,
          outcome: 'SUCCESS',
          changes: {
            uploadedSha256: file.sha256,
            sanitized: inspected.sanitized.length !== file.sizeBytes,
            ...(inspected.contentType !== file.contentType
              ? { declaredType: file.contentType, contentType: inspected.contentType }
              : {}),
            encrypted: seal,
          },
        });
      }
    });
    await this.storage.delete('quarantine', file.objectKey);
    return 'CLEAN';
  }

  private async reject(file: FileObject, reason: RejectReason, signature?: string): Promise<'REJECTED'> {
    await this.storage.delete('quarantine', file.objectKey);
    await this.prisma.inTransaction(async (tx) => {
      const updated = await tx.fileObject.updateMany({
        where: { id: file.id, scanStatus: 'PENDING' },
        data: { scanStatus: 'REJECTED', rejectReason: reason, purgedAt: this.clock.now() },
      });
      if (updated.count === 1) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          action: 'file.scan_rejected',
          resourceType: 'file',
          resourceId: file.id,
          outcome: 'DENIED',
          reason,
          changes: signature ? { signature } : null,
        });
        if (reason === 'MALWARE' && file.ownerId) {
          await tx.riskEvent.create({
            data: {
              type: 'MALWARE_UPLOAD',
              severity: 'HIGH',
              subjectUserId: file.ownerId,
              details: { fileId: file.id, signature: signature ?? null },
            },
          });
        }
      }
    });
    this.logger.warn({ fileId: file.id, reason }, 'upload rejected');
    return 'REJECTED';
  }

  private async ownedFile(userId: string, fileId: string): Promise<FileObject> {
    const file = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!file || file.ownerId !== userId) throw new AppError('NOT_FOUND');
    return file;
  }

  /** Audits staff access to a document download URL. */
  async auditStaffDownload(
    staffId: string,
    file: FileObject,
    client: ClientInfo,
    context: string,
  ): Promise<void> {
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'file.view_url_issued',
      resourceType: 'file',
      resourceId: file.id,
      outcome: 'SUCCESS',
      reason: context,
      ...clientAudit(client),
    });
  }
}

function view(f: FileObject): FileView {
  return {
    id: f.id,
    purpose: f.purpose,
    contentType: f.contentType,
    sizeBytes: f.sizeBytes,
    scanStatus: f.scanStatus,
    rejectReason: f.scanStatus === 'REJECTED' ? ((f.rejectReason as RejectReason | null) ?? null) : null,
    createdAt: f.createdAt,
  };
}
