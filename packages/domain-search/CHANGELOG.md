# Changelog

## Unreleased

- Close the popover of a suggestion badge's "Learn more" button when the button is pressed again. It closed and reopened at once.
- Breaking: Require `@wordpress/components` ^45.2.1, `@wordpress/compose` ^9.4.1, `@wordpress/data` ^11.4.1, `@wordpress/element` ^10.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/primitives` ^5.4.1, `@wordpress/react-i18n` ^5.4.1 and `@wordpress/ui` ^0.29.1.
- Show the stroke-drawn `caution` icon on unavailable results and suggestion errors, since `@wordpress/icons` 21 removes `cautionFilled`.
- Trim hyphens from domain input without a regular expression that slows down on long runs of hyphens.
- Set `color` alongside `fill` on the search button, suggestion, match-reason, bundle and banner chevron icons, so icons drawn with `currentColor` (such as stroke-drawn `@wordpress/icons`) keep their colors.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`.
- Remove the `moment` dependency. Maintenance notices now give the remaining time as a number, such as "in 1 day" instead of "in a day". Requires the `@automattic/i18n-utils` release after 2.0.0, which exports `getWpI18nLocaleSlug`.
- Export `getTimeFromNow`, which gives the time until a Unix timestamp, such as "in 1 day".

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
