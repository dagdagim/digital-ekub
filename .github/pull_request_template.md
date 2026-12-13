## What and why

<!-- One paragraph. Link the roadmap item / decision (docs/16, docs/17 D-xx). -->

## Checklist

- [ ] Tests cover the change (scenario IDs from docs/13 where applicable)
- [ ] New/changed routes: access decision declared and SEC-01 matrix updated; `pnpm contracts:generate` run
- [ ] Money: integer santim only, no floating point; ledger postings balanced
- [ ] State changes write audit + outbox in the same transaction
- [ ] No secrets, OTPs, PINs, tokens or full phone numbers in logs, errors or responses
- [ ] Schema change has a migration (and constraints.sql updated if invariants changed)
- [ ] Docs updated (API spec, decisions) when behaviour changed
