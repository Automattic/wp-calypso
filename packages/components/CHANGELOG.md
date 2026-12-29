## Unreleased

- Remove `propTypes` and the `prop-types` dependency. React 18 no longer warns in development about invalid props passed to `ExternalLink`, `FoldableCard`, `Popover`, `SegmentedControl`, `SimplifiedSegmentedControl` and `SelectDropdown`; React 19 ignored them already. Also delete `SelectDropdown`'s translatable-string prop checker. Under React 18's types, wrappers that derive their props from `SegmentedControl`, `SelectDropdown` or their items, such as `connect()`, no longer get prop types inferred from `propTypes`, so those props are typed `any`, as under React 19's types. With `noImplicitAny`, an untyped inline callback passed to such a wrapper, such as `onSelect={ ( option ) => … }`, then fails to compile: type its parameter. JSX that renders them directly is checked as before.
- Breaking: `Breadcrumbs` passes each item's content to `renderItemLink` as `children`, and in its menu the menu item's props too. Spread them onto the link instead of rendering `label`, and chain `onClick`.
- Breaking: Remove `Menu`, a wrapper around a private component that `@wordpress/components` has deprecated and will remove. Use `Menu` from `@wordpress/ui`.
- Add a dependency on `@automattic/api-core`, for the static site import progress components shared by the Dashboard and signup. The package's entry point doesn't export them.
- Breaking: Require `@wordpress/base-styles` ^15.3.1, `@wordpress/components` ^45.2.1, `@wordpress/compose` ^9.4.1, `@wordpress/data` ^11.4.1, `@wordpress/date` 6.4.1, `@wordpress/element` ^10.4.1, `@wordpress/html-entities` 5.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/primitives` ^5.4.1, `@wordpress/react-i18n` ^5.4.1, `@wordpress/ui` ^0.29.1, `@wordpress/url` ^5.4.1 and `@wordpress/warning` 4.4.1.
- `NoticeBanner`: show the stroke-drawn `caution` icon for a `level` it doesn't recognize, since `@wordpress/icons` 21 removes `cautionFilled`. Warnings keep the `info` icon.
- `HorizontalBarList`: draw folder rows with the `folder` icon, the drawing `@wordpress/icons` 20 called `file`.
- Breaking: Remove `ConfettiAnimation` and the `canvas-confetti` dependency.
- Require `colord` 2.14.1.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`, and which adds `folder`.
- `SummaryButton`: set `color` alongside `fill` on the navigation and decoration icons, so icons drawn with `currentColor` (such as stroke-drawn `@wordpress/icons`) take the same grey, and the accent color on hover.
- `FoldableCard`: set `color` alongside `fill` on the expand chevron, so its stroke-drawn icon keeps the dark grey, and the light grey when disabled.
- `FlowQuestion`, `HorizontalBarList`, `ImageCarousel` and `NoticeBanner`: set `color` alongside `fill` on their icons, so stroke-drawn icons keep their hover, status and button colors.
- `ImageCarousel`: show `caption` exactly as given, rather than stripping tags from it. `addImageCarousel` now reads Jetpack's caption HTML as text, so tags are dropped and entities such as `&#8217;` are decoded.

## 5.0.0

### Breaking Changes

- `SummaryButton`: badge intents now come from `Badge` in `@wordpress/ui` rather than `@automattic/ui`, so the accepted values change from `default | info | success | warning | error` to `draft | informational | stable | low | medium | high | none` ([#111378](https://github.com/Automattic/wp-calypso/pull/111378)). The old and new sets are disjoint, so every existing value needs updating; `default` maps to `draft`, `info` to `informational`, `success` to `stable`, `warning` to `medium`, and `error` to `high`. Badge styling, markup, and status icons also change: the previous implementation rendered an icon per intent, and the new one does not.
- `Count`: no longer accepts a `forwardRef` prop, so consumers relying on it lose the DOM ref. The default export is also no longer wrapped in `localize`, which injected an unused `translate`/`locale` pair ([#112469](https://github.com/Automattic/wp-calypso/pull/112469), [#112921](https://github.com/Automattic/wp-calypso/pull/112921)).
- `Tabs`: a controlled `selectedTabId` change now moves focus. Previously the focused tab was preserved when the active tab was recomputed ([#112947](https://github.com/Automattic/wp-calypso/pull/112947)).
- `Tooltip`: `context` is now typed. It accepts an element, a ref to one, or either wrapped in an object exposing `getDOMNode()`, matching what `Popover` has resolved since 3.0.5.
- Drop the `react-router-dom` dependency. Nothing in this package imported it, and it imposed a Node >= 20 engine requirement on every consumer.

### Other changes

- Stop importing Calypso's z-index map from published stylesheets, so the package SCSS resolves outside the monorepo ([#114281](https://github.com/Automattic/wp-calypso/pull/114281)).
- Add `ResurrectedWelcomeModal` ([#113008](https://github.com/Automattic/wp-calypso/pull/113008)).
- `SummaryButton`: add `target` and `rel` props ([#113215](https://github.com/Automattic/wp-calypso/pull/113215)).
- `CircularProgressBar`: add `ariaLabelledBy` and `ariaValueText` props ([#113338](https://github.com/Automattic/wp-calypso/pull/113338)).
- `Tooltip`: convert to TypeScript, typing the existing props ([#112921](https://github.com/Automattic/wp-calypso/pull/112921)).
- `Count`: convert to TypeScript and merge an incoming `className`; `count` is now optional and defaults to 0 ([#112921](https://github.com/Automattic/wp-calypso/pull/112921)).
- Drop the unused `@automattic/ui` dependency ([#114250](https://github.com/Automattic/wp-calypso/pull/114250)).
- Remove CSS rules that matched no markup ([#114294](https://github.com/Automattic/wp-calypso/pull/114294)).
- Update `@wordpress/components` to ^37.0.0, `@wordpress/ui` to ^0.18.0, and `@wordpress/private-apis` to ^1.51.0.

## 4.1.0

- Declare missing dependencies for published packages ([#112684](https://github.com/Automattic/wp-calypso/pull/112684)).

## 4.0.0

### Breaking Changes

- `Icon`: Remove component. Use `Icon` from `@wordpress/ui` instead.
- Use an npm-installable `@wordpress/compose` dependency range for package consumers.

## 3.0.5

- Fix popover positioning for contexts that expose DOM nodes through `getDOMNode()` (#111903).

## 3.0.4

- Declare React 19 compatibility for package consumers (#111721).

## 3.0.3

- Fix `@wordpress/base-styles/colors` usage ([#107019](https://github.com/Automattic/wp-calypso/pull/107019)).

## 3.0.2

### Breaking changes

- Remove `CoreBadge` component. Use `Badge` from `@automattic/ui` instead ([#104188](https://github.com/Automattic/wp-calypso/pull/104188)).
- Remove `DateCalendar` and `DateRangeCalendar` components. Use from `@automattic/ui` instead ([#104224](https://github.com/Automattic/wp-calypso/pull/104224)).
- Move `@storybook/addon-actions` to dev dependencies ([#105615](https://github.com/Automattic/wp-calypso/pull/105615)).

## 3.0.0

### Breaking changes

- `CoreBadge`: Fork from `@wordpress/components` and convert styles to CSS module. Static class names are no longer available ([#103568](https://github.com/Automattic/wp-calypso/pull/103568)).
- Remove `CountCard`, `CountComparisonCard`, `AnnualHighlightCards`, and `MobileHighlightCardListing` components from the package ([#103799](https://github.com/Automattic/wp-calypso/pull/103799)).

### New components

- Add new `DateCalendar` and `DateRangeCalendar` components ([#103921](https://github.com/Automattic/wp-calypso/pull/103921)).

### Enhancements

- Add `BigSkyLogo.Mark` component ([#103612](https://github.com/Automattic/wp-calypso/pull/103612)).
- Add `ValidatedFormControls` components, still in beta ([#100771](https://github.com/Automattic/wp-calypso/pull/100771)).
- `Tabs.Tablist`: added `density` prop with new `compact` variant ([#103843](https://github.com/Automattic/wp-calypso/pull/103843)).
- Add `title` to the `WooLogo` component's SVG ([#103800](https://github.com/Automattic/wp-calypso/pull/103800)).
- Add `role` prop to the `Gravatar` component ([#103888](https://github.com/Automattic/wp-calypso/pull/103888)).
- `SummaryButton`: tweak horizontal spacing to match `CardBody` ([#103573](https://github.com/Automattic/wp-calypso/pull/103573)).
- `SummaryButton`: use `border` instead of `box-shadow` ([#103555](https://github.com/Automattic/wp-calypso/pull/103555)).
- `TimeSince`: support new `lll` value for the `dateFormat` prop ([#103586](https://github.com/Automattic/wp-calypso/pull/103586)).

### Internal

- `Tabs`: make local copy of private wp components version ([#103515](https://github.com/Automattic/wp-calypso/pull/103515)).
- `Tabs`: convert to (S)CSS modules ([#103710](https://github.com/Automattic/wp-calypso/pull/103710)).

## 2.3.0

### Breaking changes

- Remove unused corporate logos for CNN, Salesforce, and Slack ([#99367](https://github.com/Automattic/wp-calypso/pull/99367)).
- Remove unused corporate logos for Bloomberg, Conde Nast, Disney, Facebook, and Time ([#99229](https://github.com/Automattic/wp-calypso/pull/99229)).
- Remove `GMClosureNotice` ([#99309](https://github.com/Automattic/wp-calypso/pull/99309)).
- Remove `ClientLogoList` ([#99463](https://github.com/Automattic/wp-calypso/pull/99463)).
- Remove `number-formatters` component and utility functions ([#99405](https://github.com/Automattic/wp-calypso/pull/99405))
- Remove `PostStatsCard` ([#99665](https://github.com/Automattic/wp-calypso/pull/99665)).
- Remove `PricingSlider` ([#102362](https://github.com/Automattic/wp-calypso/pull/102362)).

### Enhancements

- Add `FlowQuestion` component
- Add `Breadcrumbs` and `Menu` components ([#102998](https://github.com/Automattic/wp-calypso/pull/102998)).
- Add `SummaryButton` component ([#102827](https://github.com/Automattic/wp-calypso/pull/102827)).
- Add `CoreBadge` component ([#103069](https://github.com/Automattic/wp-calypso/pull/103069)).
- Add `Tabs` component ([#103231](https://github.com/Automattic/wp-calypso/pull/103231)).

## 2.1.1

- Fix import path in post-stats-card/index.tsx and fix can't resolve "assets" error #90267.

## 2.1.0

- Update social-logos to ^2.5.2 (#72876)
- Remove the `HappinessEngineersTray` component and the dependencies on `@automattic/data-stores`, `@automattic/search` and `wpcom-proxy-request`

## 2.0.1

- Add missing dependencies: `@automattic/typography` and `wpcom-proxy-request`

## 2.0.0

- Add WordPressLogo component (#64110)
- Add Spinner component (#63657)
- Add FormInputValidation component (#63760)
- Remove module-boundary types from React components (#63817)
- Add 'starter-plan' to product icon config (#63617)
- Add `shuffled` prop to `HappinessEngineersTray` to toggle shuffle feature (#63344)
- Add Gravatar and HappinessEngineersTray components (#63198)
- Add 'pro-plan' to product icon config (#61934)
- Add pagination control component (#60327)
- Detect swipe gestures in DotPager to hide popovers in containing Tasks components (#60941)
- Added AdditionalOverlayClassNames prop to Dialog component to allow customizing the modal window. (#60017)
- Docs: Remove unnecessary React import from READMEs (#58353)
- Chore: Add missing dependencies - @wordpress/base-styles (#58271)
- CompactCard: forward ref to the child component (#57893)
- Add slugs for new real-time Backup and Security plans to the product-icon map(#57563)
- Add Jetpack VideoPress Product icon and configs (#56103)
- Move Gridicon to @automattic/components (#56056)
- Update a8c deps (#55907)
  - Update @automattic/react-virtualized to ^9.22.3
  - Update gridicons to ^3.4.0
  - Update social-logos to ^2.4.0
- Move Popover to @automattic/components (#55238)
- Update dependency classnames to ^2.3.1 (#54370)
- Themes Thanks Modal: render link buttons as anchor elements (#53577)
- Remove sass tilde imports (#52800)
- Update all style packages to the latest version (#52801)
- Fix optional prop types for Dialog and ButtonBar (#51839)
- Fix borders of disabled scary buttons (#51853)
- Fix Card children key warning (#51319)
- Turn Card into function component and forward refs (#50924)
- Refactor Card to TypeScript (#50863)
- Buttons: Ensure pointer-events are disabled for busy buttons (#50906)
- Migrate Dialog to TypeScript (#50093)
- Refactor away from \_.noop() - take 2 (#50755)
- Refactor logic that turns Nav Unification on (#50711)
- Convert Suggestions to TypeScript (#50135)
- Convert ProductIcon to TypeScript (#49837)
- Refactor RootChild into function component with TypeScript (#50010)
- Convert Ribbon to TypeScript (#50009)
- Convert Button to Typescript (#49833)
- Update Our Color Palette to the Most Recent Version (#49489)
- Add jetpack_scan_realtime and jetpack_scan_realtime_monthly to jetpack-scan in product-icon config. (#49044)
- Add nav-unifcation class to dialog\_\_backdrop so that masterbar-height used is the correct. (#48873)
- Update font weights and sizes on buttons to better match Gutenberg (#47164)
- Update product-icon for wpcom-premium (#46466)
- Update product-icon config for Jetpack CRO (#46608)
- Add and import darker blue single product icons. (#46360)
- Use FormTextInput for all type="text" inputs (#45746)

### Breaking changes

- Update to React 17 and latest WordPress packages (#54793)

## 1.0.0-alpha.4

- Add `Popover`
- Add `Gridicon`

## 1.0.0-alpha.3

- Add `plain` prop to `Button`

## 1.0.0-alpha.2

- Added missing dependency on `@babel/runtime`

## 1.0.0-alpha.1

- Add ProductIcon
- Fixed SCSS errors due to missing variables and mixins

## 1.0.0-alpha.0

- Rename package from `@automattic/calypso-ui` to `@automattic/components`, keep version at 1.0.0
- Add Button
- Add Card
- Add Dialog
- Add Ribbon
- Add RootChild
- Add Suggestions

## 1.0.0

- Add ProgressBar
- Add ScreenReaderText
