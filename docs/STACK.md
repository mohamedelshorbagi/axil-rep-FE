# Stack — axil-rep-FE

Status date: 2026-12-02. The repository is empty: nothing is installed or verified yet. No version below may be assumed.

## Approved baseline
Angular (TypeScript). Exact Angular/Node/TypeScript versions, state management, UI library, test runner and package manager are NOT yet approved.

## Technology table
| Item | Choice | Version / status |
|---|---|---|
| Framework | Angular | version TBD (Phase 2) |
| Language | TypeScript | version TBD |
| State management | not selected | needs approval |
| UI component library | not selected | needs approval |
| Unit/component tests | not selected | needs approval |
| E2E tests | not selected | needs approval |
| Package manager | not selected | needs approval |

## Rules
- "TBD" or "needs approval" means NOT approved: do not install, import or reference it.
- Versions are recorded here only after being verified from the actual project files (lock files, SDK/tool output). Never copy a version from memory.
- Every new dependency needs a Plane task or an explicit approval, an entry in this file, and a stated reason.
- Approved dependencies: none yet (the repository has no commits beyond the initial setup).

## Decisions still open (Phase 2 technology selection)
Versions, libraries, test tooling, CI, hosting and auth approach. Hosting on GCP was mentioned in earlier discussion but has not been approved.

## Verification commands
`ng build`, `ng test`, `ng lint` are the standard Angular CLI commands. They only apply once the project is scaffolded; record the real commands in this file when it is.
