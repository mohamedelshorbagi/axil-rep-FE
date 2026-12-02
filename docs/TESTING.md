# Testing — axil-rep-FE

## Required for this repository
component tests for each screen, guard and form validation, RTL/Arabic rendering checks, and e2e flows for login, order desk and warehouse dispatch.

## Commands
`ng build`, `ng test`, `ng lint` are the standard Angular CLI commands. They only apply once the project is scaffolded; record the real commands in this file when it is.

## Rules
- Run the relevant checks before every commit; record real results in the PR and in PROGRESS.md.
- Never write "passed" for a check that was not executed; say "not run" and why. While the project is not scaffolded, there is nothing to run and that must be stated.
- Tests accompany behaviour: every acceptance criterion in the Plane task needs at least one test or an explicit manual verification note.
- Business rules from CLAUDE.md (price order, special discount, points, stock, GPS thresholds) must have tests where this repo implements them.
- Re-run tests after resolving merge conflicts.
- Bugs get a regression test.
