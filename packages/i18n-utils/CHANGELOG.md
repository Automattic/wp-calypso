# Changelog

## 3.0.0

- Breaking: Require `@wordpress/compose` ^9.4.1 and `@wordpress/i18n` ^7.4.1. Update your own `@wordpress/i18n` to ^7.4.1 at the same time. With an older copy installed, the locale can fall back to English.
- `useLocale` and `getWpI18nLocaleSlug` return `zh-hk` for Hong Kong Chinese translations from `@wordpress/i18n`, as they do for `zh-tw`, `zh-cn` and `zh-sg`, instead of `zh`.
- Export `getWpI18nLocaleSlug`.

## 2.0.0

- Breaking: Require `@wordpress/compose` ^9.3.0 and `@wordpress/i18n` ^7.3.0.
- Remove the `@automattic/calypso-config` dependency. `isDefaultLocale` and `isMagnificentLocale` no longer read Calypso's page config, so they also work outside Calypso.
- `localizeUrl` localizes Terms of Service links on `automattic.com/tos/` for French, German and Spanish.

## 1.3.0

- Add `getNumericFirstDayOfWeek` method as a wrapper for native (but not yet fully supported) `new Intl.Locale( locale ).getWeekInfo()`.

- Get rid of implicit lodash dependency.
- Use an npm-installable `@wordpress/compose` dependency range for package consumers.

## 1.2.4

- Declare React 19 compatibility for package consumers (#111721).

## 1.2.3

Get rid of i18n-calypso dependency

## 1.2.1

Add missing dependencies - @automattic/calypso-config

## 1.2.0

Add support for preserving trailing slash variation in `localizeUrl`

## 1.1.0

Add support for `https://apps.wordpress.com` URLs

## 1.0.1

Add missing dependencies - @automattic/languages

## 1.0.0

- Initial release
