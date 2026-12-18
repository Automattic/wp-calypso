# Changelog

## trunk

- `useLocale` and `getWpI18nLocaleSlug` return the parent locale that a variant's Calypso language file declares, as Calypso does, so Singapore Chinese gives `zh-cn` instead of `zh-sg`. Hong Kong Chinese gives `zh-hk` instead of `zh`, as Taiwan and mainland Chinese keep theirs.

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
