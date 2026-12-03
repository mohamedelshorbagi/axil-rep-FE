# Testing — axil-rep-FE

## Required for this repository
component tests for each screen, guard and form validation, RTL/Arabic rendering checks, and e2e flows for login, order desk and warehouse dispatch.

## Commands
`npx ng build` and `npx ng test --watch=false` (Vitest) work and were run for AXILR-43 (build OK, 22 tests passed). `ng lint` is not configured yet. Install with `npx -y npm@11 install`.

Browser flow (login, guards, menu by permission, Arabic RTL, reload keeps session, logout) was verified by hand against the real BE and PostgreSQL with Playwright scripts that are NOT in the repo yet; adding a Playwright spec is a follow-up.

## Rules
- Run the relevant checks before every commit; record real results in the PR and in PROGRESS.md.
- Never write "passed" for a check that was not executed; say "not run" and why. 
- Tests accompany behaviour: every acceptance criterion in the Plane task needs at least one test or an explicit manual verification note.
- Business rules from CLAUDE.md (price order, special discount, points, stock, GPS thresholds) must have tests where this repo implements them.
- Re-run tests after resolving merge conflicts.
- Bugs get a regression test.
