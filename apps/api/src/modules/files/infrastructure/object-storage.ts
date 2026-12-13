import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';

export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

/** Logical buckets: uploads land in quarantine; only scanned, sanitised objects reach private. */
export type BucketKind = 'quarantine' | 'private';

export interface PresignedUpload {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface ObjectStorage {
  bucketName(kind: BucketKind): string;
  presignUpload(input: {
    bucket: BucketKind;
    key: string;
    contentType: string;
    sizeBytes: number;
    sha256Hex: string;
    expiresInSeconds: number;
  }): Promise<PresignedUpload>;
  head(bucket: BucketKind, key: string): Promise<{ sizeBytes: number } | null>;
  /** Reads at most maxBytes + 1 bytes so callers can detect oversize objects. */
  read(bucket: BucketKind, key: string, maxBytes: number): Promise<Buffer>;
  write(bucket: BucketKind, key: string, body: Buffer, contentType: string): Promise<void>;
  delete(bucket: BucketKind, key: string): Promise<void>;
  /** Short-lived download URL; always served as an attachment. */
  presignDownload(
    bucket: BucketKind,
    key: string,
    opts: { expiresInSeconds: number; filename: string; contentType: string },
  ): Promise<string>;
}

@Injectable()
export class S3ObjectStorage implements ObjectStorage {
  private readonly client: S3Client;

  constructor(private readonly config: AppConfigService) {
    const accessKeyId = config.get('S3_ACCESS_KEY_ID');
    const secretAccessKey = config.get('S3_SECRET_ACCESS_KEY');
    this.client = new S3Client({
      region: config.get('S3_REGION'),
      endpoint: config.get('S3_ENDPOINT'),
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE'),
      // Without inline keys the SDK uses the workload identity (IRSA / instance role).
      credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
      // Pre-signed URLs carry only the checksum we sign explicitly.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  bucketName(kind: BucketKind): string {
    return kind === 'quarantine'
      ? this.config.get('S3_QUARANTINE_BUCKET')
      : this.config.get('S3_PRIVATE_BUCKET');
  }

  async presignUpload(input: {
    bucket: BucketKind;
    key: string;
    contentType: string;
    sizeBytes: number;
    sha256Hex: string;
    expiresInSeconds: number;
  }): Promise<PresignedUpload> {
    const checksum = Buffer.from(input.sha256Hex, 'hex').toString('base64');
    const command = new PutObjectCommand({
      Bucket: this.bucketName(input.bucket),
      Key: input.key,
      ContentType: input.contentType,
      ContentLength: input.sizeBytes,
      ChecksumSHA256: checksum,
    });
    // Content type, length and SHA-256 are signed: S3 rejects any other body.
    const url = await getSignedUrl(this.client, command, {
      expiresIn: input.expiresInSeconds,
      signableHeaders: new Set(['content-type', 'content-length', 'x-amz-checksum-sha256']),
      unhoistableHeaders: new Set(['x-amz-checksum-sha256']),
    });
    return {
      url,
      method: 'PUT',
      headers: {
        'Content-Type': input.contentType,
        'Content-Length': String(input.sizeBytes),
        'x-amz-checksum-sha256': checksum,
      },
      expiresAt: new Date(Date.now() + input.expiresInSeconds * 1000),
    };
  }

  async head(bucket: BucketKind, key: string): Promise<{ sizeBytes: number } | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucketName(bucket), Key: key }),
      );
      return { sizeBytes: Number(res.ContentLength ?? 0) };
    } catch (err) {
      if (err instanceof NotFound || (err as { name?: string }).name === 'NotFound') return null;
      throw err;
    }
  }

  async read(bucket: BucketKind, key: string, maxBytes: number): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucketName(bucket), Key: key, Range: `bytes=0-${maxBytes}` }),
    );
    const bytes = await res.Body!.transformToByteArray();
    return Buffer.from(bytes);
  }

  async write(bucket: BucketKind, key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName(bucket),
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async delete(bucket: BucketKind, key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucketName(bucket), Key: key }));
  }

  async presignDownload(
    bucket: BucketKind,
    key: string,
    opts: { expiresInSeconds: number; filename: string; contentType: string },
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName(bucket),
      Key: key,
      ResponseContentDisposition: `attachment; filename="${opts.filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
      ResponseContentType: opts.contentType,
    });
    return getSignedUrl(this.client, command, { expiresIn: opts.expiresInSeconds });
  }
}

interface StoredObject {
  body: Buffer;
  contentType: string;
}

/**
 * Test-suite driver (config refuses it outside NODE_ENV=test). Behaves like S3 for what the
 * application relies on, including rejecting uploads that differ from the signed declaration.
 */
@Injectable()
export class MemoryObjectStorage implements ObjectStorage {
  private readonly objects = new Map<string, StoredObject>();
  private readonly intents = new Map<
    string,
    { contentType: string; sizeBytes: number; sha256Hex: string; expiresAt: Date }
  >();

  bucketName(kind: BucketKind): string {
    return `memory-${kind}`;
  }

  async presignUpload(input: {
    bucket: BucketKind;
    key: string;
    contentType: string;
    sizeBytes: number;
    sha256Hex: string;
    expiresInSeconds: number;
  }): Promise<PresignedUpload> {
    const expiresAt = new Date(Date.now() + input.expiresInSeconds * 1000);
    const url = `memory://${input.bucket}/${input.key}`;
    this.intents.set(url, {
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      sha256Hex: input.sha256Hex,
      expiresAt,
    });
    return {
      url,
      method: 'PUT',
      headers: { 'Content-Type': input.contentType, 'Content-Length': String(input.sizeBytes) },
      expiresAt,
    };
  }

  /** What a client's PUT to the pre-signed URL does. */
  async putPresigned(url: string, body: Buffer, contentType: string): Promise<void> {
    const intent = this.intents.get(url);
    if (!intent || intent.expiresAt.getTime() < Date.now()) throw new Error('403 expired or unknown URL');
    if (intent.contentType !== contentType || intent.sizeBytes !== body.length) {
      throw new Error('403 signature mismatch');
    }
    // S3 verifies the signed x-amz-checksum-sha256 against the body.
    if (createHash('sha256').update(body).digest('hex') !== intent.sha256Hex) {
      throw new Error('400 BadDigest');
    }
    const [bucket, ...rest] = url.slice('memory://'.length).split('/');
    this.objects.set(`${bucket}/${rest.join('/')}`, { body: Buffer.from(body), contentType });
  }

  /** Test hook: tamper with an object after upload (simulates a hostile client or bucket). */
  async writeRaw(bucket: BucketKind, key: string, body: Buffer): Promise<void> {
    this.objects.set(`${bucket}/${key}`, {
      body: Buffer.from(body),
      contentType: 'application/octet-stream',
    });
  }

  has(bucket: BucketKind, key: string): boolean {
    return this.objects.has(`${bucket}/${key}`);
  }

  async head(bucket: BucketKind, key: string): Promise<{ sizeBytes: number } | null> {
    const o = this.objects.get(`${bucket}/${key}`);
    return o ? { sizeBytes: o.body.length } : null;
  }

  async read(bucket: BucketKind, key: string, maxBytes: number): Promise<Buffer> {
    const o = this.objects.get(`${bucket}/${key}`);
    if (!o) throw new Error('NoSuchKey');
    return o.body.subarray(0, maxBytes + 1);
  }

  async write(bucket: BucketKind, key: string, body: Buffer, contentType: string): Promise<void> {
    this.objects.set(`${bucket}/${key}`, { body: Buffer.from(body), contentType });
  }

  async delete(bucket: BucketKind, key: string): Promise<void> {
    this.objects.delete(`${bucket}/${key}`);
  }

  async presignDownload(
    bucket: BucketKind,
    key: string,
    opts: { expiresInSeconds: number },
  ): Promise<string> {
    if (!this.objects.has(`${bucket}/${key}`)) throw new Error('NoSuchKey');
    return `memory://${bucket}/${key}?expires=${Date.now() + opts.expiresInSeconds * 1000}`;
  }
}
