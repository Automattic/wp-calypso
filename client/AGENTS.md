# Calypso Client

## Glossary

- **Dashboard** (MSD, multi-site dashboard): `client/dashboard/`. New hosting features go here. Uses TanStack Query + TanStack Router.
- **Classic Calypso**: `client/my-sites/` and `client/me/`. Uses Redux + page.js routing. `client/my-sites/` is deprecated and being untangled.
- **Onboarding** (signup, Stepper): `client/landing/stepper/` for new flows, `client/signup/` for the older framework.
- **Checkout**: `client/my-sites/checkout/`. Not deprecated.
- **Login**: `client/login/` and `client/blocks/login/`.
- **Reader**: `client/reader/`. New data fetching uses TanStack Query, not Redux.
- **Stats** (Odyssey Stats in wp-admin): `client/my-sites/stats/`, also built by `apps/odyssey-stats/`. Not deprecated.
- **Automattic for Agencies** (A4A): `client/dashboard/app-a4a/` for new features. `client/a8c-for-agencies/` is deprecated.
- **Jetpack Cloud**: `client/jetpack-cloud/`. Deprecated.
- **Jetpack Connect**: `client/jetpack-connect/`. Connects self-hosted sites to WordPress.com.

## UI

- Use `@wordpress/ui` components in new code, and follow the `wp-package-ui` skill.

## CSS

- Use logical properties (`margin-inline-start`, not `margin-left`).
- Write class names in full, without `&--` or `&__`.
- Don't hardcode colors. Use `--wpds-*` tokens in the Dashboard and semantic variables such as `var(--color-text)` elsewhere, where ESLint rejects the tokens in scripts.
- Don't write fallbacks for `--wpds-*` tokens (`var(--wpds-border-radius-md, 4px)`): the build adds them, and lint rejects them. Write the full token name, since the build can't add one to a name assembled at runtime.
- Import the stylesheet for every class a component renders. Don't rely on another component having imported it.

## Internationalization

- Use `@wordpress/i18n` in new files, even if nearby ones use `i18n-calypso`, unless the area's own `AGENTS.md` says otherwise (e.g. the Reader).
- Format displayed counts with `formatNumber()` from `@automattic/number-formatters`, and use `%s` for the result. See [number formatting guidance](../docs/i18n.md#formatting-displayed-quantities).

## Testing

- Prefer `userEvent` over `fireEvent`.
- Prefer `toBeVisible()` over `toBeInTheDocument()`. To assert that an element is absent, use `.not.toBeInTheDocument()`.
