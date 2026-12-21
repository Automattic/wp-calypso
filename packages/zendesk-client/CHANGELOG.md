# Changelog

## Unreleased

- Breaking: Require `@wordpress/api-fetch` ^8.4.1, `@wordpress/components` ^45.1.0, `@wordpress/data` ^11.4.1, `@wordpress/element` ^10.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/react-i18n` ^5.4.1 and `@wordpress/url` ^5.4.1.
- Strip trailing punctuation from links without a regular expression that slows down on long runs of punctuation.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`.

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
