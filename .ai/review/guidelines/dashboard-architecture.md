`client/dashboard` is the new multi-site Dashboard. Its rules are in `client/dashboard/AGENTS.md`, with
details in `client/dashboard/docs/`. Read the doc that matches the change before flagging a convention.

- Self-contained: no Redux, no `calypso/state`, no `react-redux`, no `page`, and no new `calypso/*` imports
  beyond the allow-list in `client/dashboard/eslint.config.mjs`. Lint catches most of these; `react-redux`
  and `page` it does not.
- Never branch on `appConfig.name`. Use `siteTypeSupportsFeature()` or an `AppConfig` property.
- Code is being moved into feature areas, sub-features and `app-dotcom/routes/` (see
  `docs/directory-structure.md`). A move is not a finding, and the router, A4A and Classic rendering screens
  from `app-dotcom/routes/` is intended. Check that a move changes no behaviour and that imports still go
  from apps to areas to shared code.
- Generic packages (`packages/**`) must not take Dashboard-specific code or providers.
- Snackbars go through `withSnackbar()`; Tracks through `useAnalytics()`.
- Intl and `toLocale*` calls get `useIntlLocale()` or `getIntlLocale()`, never `undefined` or the browser
  locale.
- Google Translate safety: don't swap elements across a loading boundary; keep one element mounted and
  toggle its state (`TextBlur isBlurred`).
- Derive values instead of syncing them into state with `useEffect`.
- A4A screens inside the Dashboard (`client/dashboard/agency/**`, `app-a4a/**`) link with A4A routes, not
  `wpcomLink()`.

Severity: a boundary or `appConfig.name` violation is `medium`; a crash or wrong locale on a real path is
`high`.
