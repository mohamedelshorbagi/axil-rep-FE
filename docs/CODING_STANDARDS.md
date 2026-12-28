# Coding standards — axil-rep-FE

Language/framework style follows the official conventions of the approved stack once its versions are approved (Angular (TypeScript). Exact Angular/Node/TypeScript versions, state management, UI library, test runner and package manager are NOT yet approved.). The rules below apply now.

## Naming and structure
- Names describe the business concept (order, pharmacy, batch, visit), using the vocabulary in the Plane tasks and BRD. Same word, same meaning across all five repos (e.g. order states exactly as listed in CLAUDE.md).
- Feature code is grouped by capability, mirroring the Plane epics. Reuse before adding. No dead code, no commented-out code.

## Quality
- Component templates live in a `.html` file beside the component (`templateUrl`), never inline in the `.ts` file. Test host components in spec files may keep a tiny inline template.
- Component styles live in a `.scss` file beside the component (`styleUrl`), never inline in the `.ts` file.
- Each component has its own folder named after it (`my-visits/my-visits.ts`, `.html`, `.scss`, `.spec.ts`); a file that declares several small components may stay together in one folder.
- Keep functions small and single-purpose; keep business rules out of UI/controllers where the architecture says they belong.
- Handle errors explicitly: return clear, non-leaky error messages; never swallow exceptions; log with context but without personal data or secrets.
- All user-visible text goes through i18n (English and Arabic); never hard-code strings, company names or colours.
- Comments explain why, not what. Public contracts are documented.

## Security and maintainability
- No tokens in local storage unless the approved auth design says so; sanitise all rendered user content; never ship secrets or per-company credentials in the bundle; role checks mirror but never replace server authorisation.
- No new dependency without approval (see STACK.md). Pin versions once approved.
- Backward compatibility: do not break an API/contract used by another repo without a coordinated set of Plane tasks.
- Mock and test data must be clearly fake; never real pharmacies, doctors or numbers.

## Styling
- Colours, font sizes and weights, spacing, radii and durations come from the tokens in `src/styles/_tokens.scss`; no literal colours or font sizes in components. PrimeNG is themed in `core/config/theme.ts`, never with `::ng-deep`.
- Statuses use `app-status`; loading, empty and error states use `app-skeleton`, `app-empty` and `app-error`.
