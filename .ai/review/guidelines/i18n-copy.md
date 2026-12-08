User-facing strings use `@wordpress/i18n` (`__`, `_n`, `_x`, `sprintf`, `createInterpolateElement`). The
Dashboard rules are in `client/dashboard/docs/i18n.md` and `client/dashboard/docs/typography-and-copy.md`.
ESLint already checks placeholders, variables passed to `__()` and ellipses.

- Translate whole sentences. Concatenating translated fragments, or leaving punctuation or a word outside
  the string, breaks languages with different word order.
- Placeholders go through `sprintf` with a `translators:` comment that says what each one is.
- Don't mix `sprintf` with `createInterpolateElement` on the same string; use self-closing elements for
  dynamic values instead.
- A `__()` call at module level runs once and doesn't change when the user switches language. Call it
  during render or in a function.
- Numbers, dates, lists and currencies use the user's locale (`formatNumber()`, `Intl` with
  `useIntlLocale()`), never a hardcoded `'en'` or the browser default.
- Dashboard copy uses US spelling, sentence case, curly quotes and apostrophes, and ends sentences with a
  period. Snackbars read "X saved." and "Failed to save X.".
- Strings meant for an AI model or an API, not a person, are left untranslated on purpose.

A string that can't be translated correctly is `medium`; a copy-style slip is `low`.
