# 15 — Deployment Architecture

## 1. Environments

| Environment | Purpose | Data | Providers | Deploy trigger |
|---|---|---|---|---|
| Local | Development | Seeded synthetic | Sandbox adapter, SMS sink | `docker compose up` |
| CI | Automated tests | Ephemeral (Testcontainers) | Sandbox | Every PR |
| Staging | Integration, QA, pilot rehearsal, DAST | Synthetic seed | Provider **sandboxes** + sandbox adapter | Merge to `main` (auto) |
| Production | Live service | Real | Contracted providers only; sandbox refused at boot | Tag + manual approval |

Staging mirrors production topology (smaller sizes) so migrations, network policies and secrets
handling are exercised before production.

## 2. Hosting decision (pending D-09)

Data-residency expectations for financial and personal data in Ethiopia may require hosting in-country
(local data centres / local cloud providers) rather than a foreign public cloud. The deployment is
therefore designed to be **cloud-agnostic**:

* Kubernetes (managed where available; otherwise k3s/RKE2 on local VMs) + Helm.
* PostgreSQL: managed service if available in-country; otherwise Patroni/CloudNativePG operator with
  streaming replica, PITR to object storage.
* Object storage: any S3-compatible (MinIO cluster on-prem or provider service).
* Secrets: external secret manager (Vault or provider KMS) via External Secrets Operator.
* Observability stack self-hostable (OTel Collector, Prometheus, Loki, Tempo, Grafana); Sentry SaaS or
  self-hosted depending on the residency decision for error payloads.

## 3. Production topology

```mermaid
flowchart TB
  Internet((Internet)) --> CDN["CDN + WAF<br/>(TLS, bot rules, rate limits)"]
  Providers((Payment providers)) --> CDN
  CDN --> LB["Public ingress (L7)"]
  Staff((Staff via VPN / ZTNA)) --> ILB["Internal ingress<br/>IP allow-list"]

  subgraph K8s["Kubernetes cluster (private subnets)"]
    LB --> WEB["web (Next.js) ×2+"]
    LB --> API["api ×3+ (HPA)"]
    ILB --> ADMIN["admin (Next.js) ×2"]
    ILB --> APIA["api (admin routes) — same image,<br/>ADMIN_ROUTES_ENABLED=true"]
    WEB --> API
    ADMIN --> APIA
    WF["worker-financial ×2"]
    WN["worker-notify ×2"]
    WB["worker-batch ×1"]
    MIG["migration Job (pre-deploy)"]
    OTEL["OTel collector"]
  end

  API & APIA & WF & WN & WB --> PG[("PostgreSQL primary<br/>+ sync/async replica")]
  API & APIA & WF & WN & WB --> RQ[("Redis — queues")]
  API & APIA --> RC[("Redis — cache/rate limits")]
  API & APIA & WF & WB --> S3[("Object storage<br/>private buckets")]
  WF --> Providers
  WN --> FCM((FCM)) & SMS((SMS gateway))
  K8s -.-> OBS["Logs / metrics / traces / Sentry"]
  PG --> BK[("Encrypted backups<br/>+ WAL archive, 2nd site")]
```

* Public `api` deployment has `ADMIN_ROUTES_ENABLED=false`: admin controllers are not even registered
  on internet-facing pods. A separate `api-admin` deployment (same image) serves `/api/v1/admin/*`
  only behind the internal ingress.
* NetworkPolicies: default deny; explicit egress to DB, Redis, object store, provider endpoints,
  FCM/SMS, OTel.
* Pod security: non-root, read-only FS, dropped capabilities, resource limits, PDBs, anti-affinity
  across nodes/zones.

## 4. CI/CD (GitHub Actions)

```mermaid
flowchart LR
  PR["Pull request"] --> L["lint + typecheck<br/>(turbo, dart analyze)"]
  L --> U["unit + domain tests"]
  U --> I["integration + e2e + financial<br/>(Testcontainers)"]
  I --> C["contract: openapi drift,<br/>oasdiff, client codegen compile"]
  C --> S["security: CodeQL, OSV, gitleaks"]
  S --> M{"merge to main"}
  M --> B["build images (multi-stage)<br/>SBOM, Trivy scan, cosign sign"]
  B --> ST["deploy staging:<br/>migration Job → helm upgrade"]
  ST --> SM["smoke + e2e (Playwright)<br/>+ ZAP baseline"]
  SM --> T{"release tag"}
  T --> AP["manual approval<br/>(2 reviewers, change record)"]
  AP --> PRD["production: migration Job →<br/>canary 10% → metrics check → 100%"]
```

* Mobile pipeline: `flutter analyze` + tests on PR; signed builds via CI on tag (Play internal track,
  TestFlight); store credentials in GitHub Environments secrets; forced-upgrade support through
  `GET /app-config` (`minSupportedVersion`) for security fixes.
* GitHub Actions pinned by SHA; OIDC to cloud/secret manager (no long-lived deploy keys); protected
  environments require reviewers.
* Rollback: application rollback via Helm to previous revision; database is forward-only (expand/
  contract makes the previous app version compatible with the new schema).

## 5. Local development (Docker Compose)

`infra/docker/docker-compose.yml` services: `postgres:18`, `redis:7` (queues) + `redis:7` (cache),
`storage` (RustFS, S3-compatible) + bucket bootstrap (`storage:init`), `clamav`, `otel-collector` + `jaeger` (optional profile), `sms-sink`
(captures SMS to a local web UI), `api`, `worker`, `web`, `admin`. `pnpm dev` runs apps on the host
against compose infrastructure; `pnpm db:reset` migrates and seeds.

## 6. Configuration and secrets

* 12-factor env vars, validated at boot (Zod). Each app has `.env.example` with placeholders, e.g.:

```dotenv
# apps/api/.env.example  — placeholders only, never real values
NODE_ENV=development
DATABASE_URL=postgresql://app_runtime:CHANGE_ME@localhost:5432/digital_ekub
REDIS_QUEUE_URL=redis://localhost:6379/0
REDIS_CACHE_URL=redis://localhost:6380/0
S3_ENDPOINT=http://localhost:9000
S3_BUCKET_PRIVATE=digital-ekub-private
S3_BUCKET_QUARANTINE=digital-ekub-quarantine
JWT_SIGNING_KEY_REF=local/jwt-signing-key
FIELD_ENCRYPTION_KMS_KEY_REF=local/field-key
OTP_PEPPER_REF=local/otp-pepper
SMS_PROVIDER=sink
FCM_CREDENTIALS_REF=local/fcm
PAYMENT_PROVIDERS_ENABLED=SANDBOX
SANDBOX_PROVIDER_ENABLED=true
CUSTODY_ENABLED=false
PUBLIC_EKUB_ENABLED=false
ADMIN_ROUTES_ENABLED=true
SENTRY_DSN=
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
```

* `*_REF` values are names in the secret manager; the app resolves them at boot. Local development
  uses a file-based secret provider in `.secrets/` (git-ignored).

## 7. Production readiness checklist (abridged)

The working list, with status and evidence per item, is [go-live-checklist.md](go-live-checklist.md);
the chart is `infra/helm/digital-ekub` and the Phase 7 choices are in ADR 0008.

Legal sign-off for operating mode · provider contracts · secret rotation tested · backups + restore
drill passed · pen-test findings closed · runbooks reviewed · on-call rota · status page · support
procedures (am/en) · data-protection notices published · incident response plan · capacity test
passed · monitoring/alerting verified by fire drill.
