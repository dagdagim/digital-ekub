# 17 — Unresolved Business and Regulatory Decisions

> **Not legal advice.** The legal instruments named below are starting points for Ethiopian counsel
> to confirm, including whether they are current, amended or superseded. No regulatory approval,
> licence exemption or provider partnership is assumed anywhere in this design.

Each decision has a **safe default already built into the design**, so engineering can proceed
without silently inventing rules. Owners: **BIZ** (founders/product), **LEGAL** (counsel),
**COMP** (compliance), **FIN** (finance), **ENG**.

## 1. Regulatory (gate go-live features)

| ID | Decision | Why it matters | Safe default in the design | Owner | Blocks |
|---|---|---|---|---|---|
| D-01 | Which operating model is lawful for us, and does it require NBE authorisation (e.g. payment instrument issuer / payment system operator licensing under the National Payment System Proclamation No. 718/2011 as amended, and related NBE directives)? | Holding or directing customer funds is regulated activity. A provider partnership does **not** automatically remove our own licensing obligations. | Launch in `TRACKING` mode only; `CUSTODY_ENABLED=false`; production boot refuses custody without a recorded authorisation reference | LEGAL | Custodial collections/payouts |
| D-02 | Customer-fund safeguarding: segregated/trust account, which institution, reconciliation and reporting duties | Determines ledger accounts for settlement, sweeps, and reports | Ledger models funds as liabilities in `GROUP_POOL`; settlement-sweep journals deferred to Phase 4b | LEGAL + FIN | Custodial go-live |
| D-03 | Are **public** Ekubs (strangers pooling money via an organizer) permissible without additional authorisation? Could they be viewed as unlicensed deposit mobilisation (banking law) or a collective scheme? Any city/regional Ekub registration rules? | Public Ekub is the highest regulatory and fraud exposure | `PUBLIC_EKUB_ENABLED=false` in production; full feature built and tested; enabling needs legal opinion + organizer verification process | LEGAL + COMP | Public Ekub |
| D-03b | May unauthenticated visitors browse public Ekubs? | Marketing vs. scraping/abuse | Discovery requires login | BIZ | — |
| D-04 | Is any random-draw (እጣ) allocation lawful (lottery/gaming regulation)? | Traditional practice; users will ask for it | Not implemented; no enum value | LEGAL | Random draw feature |
| D-05 | AML/CFT obligations (AML/CFT Proclamation No. 780/2013 and Financial Intelligence Service requirements): are we a reporting entity? Thresholds for KYC levels, transaction monitoring, STR/CTR reporting, record keeping | Drives KYC levels, limits, monitoring rules, retention | KYC L0/L1/L2 with configurable limits per level; risk events; full audit trail; retention configurable | LEGAL + COMP | Limits configuration, custody |
| D-06 | Personal data protection (Personal Data Protection Proclamation No. 1321/2024): lawful basis, consent wording, data-subject rights, cross-border transfer, breach notification, DPO/registration duties | Hosting, consent screens, deletion flow | Minimisation, encryption, deletion-with-retention flow, no cross-border transfer assumed | LEGAL | Launch |
| D-07 | Financial consumer protection (NBE consumer-protection directive): disclosure, complaint-handling SLAs, fee transparency | Dispute SLAs, disclosure texts | Disputes with SLA fields; fee disclosure mandatory before any charge; fees disabled | LEGAL + COMP | Launch |
| D-08 | Legal effect of in-app agreement acceptance (Electronic Transactions Proclamation No. 1205/2020 or successor): is OTP-confirmed acceptance with agreement hash sufficient evidence to enforce member obligations? | Recovery from defaulters depends on it | Agreement hash + timestamp + OTP-verified session stored per member | LEGAL | Default recovery |
| D-09 | Data residency / hosting location for financial and personal data | Infrastructure choice | Cloud-agnostic Kubernetes design; no provider lock-in | LEGAL + ENG | Production infra |
| D-10 | Record retention periods (KYC documents, transactions, audit, webhooks, logs) | Conflicts with deletion requests | All periods configuration; nothing purged until set | LEGAL | Retention jobs |
| D-11 | Tax: VAT on subscriptions and fees, invoice format requirements (e.g. ERCA/Ministry of Revenues e-invoicing), withholding | Invoice data and ledger tax lines | `TAX_PAYABLE` account and `taxAmount` on invoices; tax rate configuration | FIN + LEGAL | Paid subscriptions |
| D-12 | Fee legality: may we charge contribution/payout service fees, late fees (and to whom)? | Revenue model; consumer protection | Fees disabled; late fees (if any) go to the group pool, never the platform; fee schedule needs legal reference to activate (DB CHECK) | LEGAL + BIZ | Fee revenue |
| D-13 | Provider contracts: settlement timing, who legally holds funds in transit, chargeback/reversal rules, liability split, required controls | Ledger in-transit accounts, risk, SLAs | Adapters abstract providers; LIVE requires contract reference | BIZ + LEGAL | Each provider go-live |
| D-14 | Minimum age and capacity to contract (18+?), guardianship | Registration rules | Require DOB at L1; under-18 blocked from joining groups (configurable) | LEGAL | L1 KYC |

## 2. Business rules (gate specific features, defaults are live)

| ID | Decision | Safe default implemented | Owner |
|---|---|---|---|
| D-15 | Ethiopian-calendar schedules (monthly by Ethiopian month; Pagume handling) | Gregorian schedules only; enum reserved | BIZ |
| D-16 | Group termination wind-down: how members' net positions are settled; who pursues debts of members who already received payout | Termination requires approval + explicit plan; net positions computed from ledger; debt handled via dispute | BIZ + LEGAL |
| D-17 | Exit and substitution after activation (who may replace a leaver, how past contributions are settled between them) | Exit after activation not allowed; substitution disabled | BIZ |
| D-18 | Multiple or fractional shares per member ("half Ekub", "two slots") | One position per membership (DB unique + CHECK `rounds = members`); schema extensible | BIZ |
| D-19 | Default risk mitigations: collateral, guarantors, organizer guarantee, reputation display, early-position eligibility | `BLOCK_UNTIL_SETTLED`; organizer guarantee and pro-rata as opt-in rules; organizer barred from early positions in public groups; transparent reputation (completed groups, late count) | BIZ + LEGAL |
| D-20 | Wrong-recipient payout recovery and who bears losses from platform errors | Incident + approval-gated adjustments; no automatic platform compensation | BIZ + FIN |
| D-21 | Limits: contribution min/max, group size max, payout amount thresholds per KYC level, dual-approval threshold | Config values (placeholders: 10.00–500,000.00 ETB; 2–500 members; dual approval > 100,000.00 ETB) | BIZ + COMP |
| D-22 | Subscription tiers, prices, entitlements, trial length, grace on non-payment | Plans versioned in DB; FREE tier for private TRACKING groups; paid tiers unlock public groups/reports/larger limits | BIZ |
| D-23 | Organizer obligations and liability (terms of service), organizer verification criteria for public groups | L2 KYC + manual compliance review + trade licence for business organizers | BIZ + LEGAL |
| D-24 | Collector model in tracking mode: allow organizer-collects, recipient-direct, or both | Both supported, chosen per group in rules | BIZ |
| D-25 | Dispute outcomes the platform can impose (vs. advisory), escalation to external arbitration | Platform resolutions limited to platform-controlled actions (records, holds, refunds of custodial funds); otherwise advisory | LEGAL |
| D-26 | Payment aggregator vs. direct provider integrations; which first | Aggregator first, port supports both | BIZ |
| D-27 | SMS provider, sender ID registration, OTP delivery fallback (voice? second channel?) | SMS port with one provider + monitoring; no voice fallback | BIZ + ENG |
| D-28 | Amharic agreement text authority: which language version prevails | Agreement stored in the locale the member accepted, with hash; product to supply bilingual templates | LEGAL |
| D-29 | Support for diaspora members (non-Ethiopian phone numbers, foreign IDs) | Ethiopian mobile numbers only; foreign passports accepted as L2 document type only if D-05 allows | BIZ + LEGAL |
| D-30 | Bidding/discount Ekub (members bid to receive earlier at a discount) | Not supported (interest-like economics) | LEGAL |

## 3. Process

* Each decision gets an owner and a due date in the project tracker; outcomes are recorded as ADRs.
* A changed default is a configuration change plus tests where possible; where the schema is
  affected (D-15, D-18) the extension points already exist.
