# Multi-site Dashboard

This is the new hosting dashboard for WordPress.com.

## Sub-area Guides

- **me/billing-purchases/** — Billing & purchase management (cancel flows, payment methods, DataViews)
- **sites/** — `/sites/*` pages (single-notice invariant for on-load banners)

## Conventions

- Use TanStack Query and TanStack Router.
- Declare the search params a page keeps (filters, date ranges, page numbers) in the route's `validateSearch`, and change them with `router.navigate`. The router parses search values as JSON before `validateSearch` runs, so `?id=123` arrives as a number: validate a numeric param as a number there, not as a string. Read and remove one-shot params (flash ids, callbacks, notice flags) with `useConsumeSearchParams` from `app/hooks/use-consume-search-params`. Remove any other param in the one `router.navigate( { search, replace: true } )` its event makes: the app always registers a navigation blocker, which defers history writes, so a second navigation in the same task starts from the old search and puts the param back. Don't write the URL with `window.history`: a write without the entry's state drops the router's key and index, which `useCanGoBack` and scroll restoration read, and a router navigation in progress overwrites it. The exceptions are code that runs before the router is created and components that also render outside the dashboard router, like `sites/site-launch/components/site-launch-celebration-modal`. Some older code still writes `window.history` directly; don't copy it.
- Don't use Redux and `calypso/state`.
- **Never branch on `appConfig.name`** (e.g. `if (appConfig.name === 'dotcom')`). The dashboard has many variants; hardcoding behavior per variant doesn't scale. Some alternatives:
  1. If the behavior depends on the **site** (e.g. available features, capabilities), use `siteTypeSupportsFeature()` or extend `SiteTypeFeatureSupports` in `utils/site-type-feature-support.ts`.
  2. If the behavior genuinely differs per dashboard variant, add a property to `AppConfig` that each variant provides, and branch on that property instead of the name.
  3. Before doing either, ask: if this UX is better for one variant, wouldn't it be better for all users? Prefer a single code path when possible.

### Mutations

Show a mutation's snackbars with `withSnackbar()` from `app/snackbars/with-snackbar`. Its doc comment covers messages built from the result, notices with `actions`, an `id`, an `icon` or an error `status`, and which error option to pick, and lint rules flag the alternatives. When a message needs a value the variables don't carry, add an optional field the request ignores to the factory's variables, like `settingName` in `userNotificationsSettingsMutation()`.

When a mutation's call sites need different notices, build the message from the variables, or give each call site its own `useMutation( withSnackbar( factory(), … ) )`, like `disclosePrivacyMutation` and `redactPrivacyMutation` in `domains/domain-contact-details`. When a component's callers pass in the mutation, they wrap it with `withSnackbar()` themselves.

Write a notice by hand in `onSuccess` or `onError` only when `withSnackbar()` can't decide it, and say which of these applies in the `eslint-disable-next-line no-restricted-syntax` comment:

- The mutation also runs through `mutateAsync()`, whose caller shows its own notice or none.
- The notice waits for something after the mutation settles, like a list refresh.

Put component-specific `onSuccess` and `onError` handling on the `mutate()` call by default, e.g. if the component proceeds to another step after the mutation is complete. Set it on `useMutation()` only when it must run even if the component unmounts first, and then call the factory's own callback too, as the README example shows. See [Adding mutations](../../packages/api-queries/README.md#adding-mutations) for why.

### Internationalization

- When calling locale-aware formatting functions (`toLocaleDateString`, `toLocaleString`, `Intl.*`, etc.), pass the user's locale from `useIntlLocale()` (`app/locale`) rather than `undefined`. Passing `undefined` falls back to the browser/OS locale, so output silently drifts from the user's WordPress.com language setting.
- Do **not** pass `useLocale()` to `Intl` constructors or locale-sensitive `Date` methods. It returns the WordPress.com locale slug, which prefers the locale variant, and some variants are not valid BCP 47 — they append the variant with an underscore (`sr_latin`, `de_formal`). `Intl` throws a `RangeError` on those and takes the page down. `useIntlLocale()` normalises it; in non-hook contexts use `getIntlLocale()` from `utils/locale`.
- `useLocale()` is still the right value everywhere the WordPress.com slug is expected: translations, `localizeUrl()`, and API `locale` parameters.

### Google Translate crash safety

When fixing a `react-google-translate` ESLint warning, leave a one-line comment noting the otherwise-pointless-looking change (an "unnecessary" `<span>`, a dropped `?.`) dodges a Google Translate DOM crash (react/react#11538) — else the next editor reverts it.

Translators wrap translated text in `<font>` elements, reparenting nodes React thinks it owns. React then calls `removeChild`/`insertBefore` on a parent that no longer holds the node and the whole page crashes. The lint rules don't catch every shape, so when writing or reviewing a component that renders differently while data loads:

- **Never swap one element for another across a loading boundary.** `isLoading ? <TextSkeleton length={ 6 } /> : <Text>{ value }</Text>` mounts a different element in each branch. Keep a single `<TextBlur isBlurred={ isLoading }>` mounted and change only its text.
- **This includes branches that return a bare string.** A `return 'Not found';` next to a `return <Foo />;` is the same element/text swap. Route every branch through the same mounted element and vary only the string inside it.
- **Prefer flipping a prop over adding or removing a node.** `{ ! isLoading && <div>{ description }</div> }` inserts and removes a sibling; where the design allows, mount it unconditionally and blur it instead.

### Testing

- Read [docs/testing.md](./docs/testing.md) before writing or modifying tests.

### Dark mode

- Dark mode comes from the WPDS `ThemeProvider` (`app/theme-provider.tsx`), which generates every `--wpds-*` token for the user's color scheme. Style with `--wpds-*` tokens (or the `--dashboard-*` aliases of them) and the component works in both modes with no dark-specific CSS.
- Don't add `:root[data-theme='dark']` blocks, `when-dark-theme` blocks or hex colors. If a component you don't own hardcodes a light color, map it to tokens in `app/wp-components-overrides.scss` or `app/_dark-theme.scss` with a one-line comment naming the limitation and what removes it.
- Don't set `--wpds-*` properties; Stylelint rejects it. Pass a token to the component's color prop instead (for example `Progress.Indicator color`).
- `client/lib/color-scheme/dark-theme.scss` is the legacy dark theme for Reader and /themes, which don't have the provider yet. Don't extend it for the Dashboard.
