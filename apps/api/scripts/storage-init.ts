/**
 * Creates the two buckets and lets browsers upload into quarantine with pre-signed URLs.
 *   pnpm --filter @digital-ekub/api storage:init
 *
 * Local development and staging only: production buckets are created by the infrastructure
 * code with the same settings (private, versioned, CORS limited to the web origins).
 * UPLOAD_CORS_ORIGINS: comma-separated origins allowed to PUT (default http://localhost:3200).
 */
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { loadConfig } from '../src/config/config.service';

async function main(): Promise<void> {
  // Like the API (whose Prisma client reads .env), take local settings from .env when present.
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env: the environment is already set (CI, staging job).
  }
  const config = loadConfig();
  if (config.NODE_ENV === 'production') throw new Error('storage:init is for development and staging');
  const accessKeyId = config.S3_ACCESS_KEY_ID;
  const secretAccessKey = config.S3_SECRET_ACCESS_KEY;
  const s3 = new S3Client({
    region: config.S3_REGION,
    endpoint: config.S3_ENDPOINT,
    forcePathStyle: config.S3_FORCE_PATH_STYLE,
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
  });
  const origins = (process.env.UPLOAD_CORS_ORIGINS ?? 'http://localhost:3200')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  // Logs name buckets by role, not by name: nothing read from the config (which also holds the
  // storage secret) is printed.
  const buckets = [
    { role: 'quarantine', bucket: config.S3_QUARANTINE_BUCKET },
    { role: 'private', bucket: config.S3_PRIVATE_BUCKET },
  ];
  for (const { role, bucket } of buckets) {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
      console.log(`${role} bucket: exists`);
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
      console.log(`${role} bucket: created`);
    }
    try {
      await s3.send(
        new PutPublicAccessBlockCommand({
          Bucket: bucket,
          PublicAccessBlockConfiguration: {
            BlockPublicAcls: true,
            IgnorePublicAcls: true,
            BlockPublicPolicy: true,
            RestrictPublicBuckets: true,
          },
        }),
      );
    } catch (err) {
      // Not every S3-compatible server implements it; buckets are private by default anyway.
      console.log(`${role} bucket: public access block not supported (${(err as Error).name})`);
    }
  }

  // Uploads go to quarantine only; downloads are pre-signed GETs opened as attachments.
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: config.S3_QUARANTINE_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: origins,
            AllowedMethods: ['PUT'],
            AllowedHeaders: ['content-type', 'x-amz-checksum-sha256'],
            MaxAgeSeconds: 600,
          },
        ],
      },
    }),
  );
  console.log(`quarantine bucket: uploads allowed from ${origins.join(', ')}`);
}

main().catch((err: unknown) => {
  console.error((err as Error).message);
  process.exit(1);
});
