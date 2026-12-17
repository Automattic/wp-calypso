# Changelog

## Unreleased

- Breaking: Require `@wordpress/api-fetch` 8.3.0, `@wordpress/components` ^45.1.0, `@wordpress/data` ^11.3.0, `@wordpress/element` ^10.3.0, `@wordpress/html-entities` ^5.3.0, `@wordpress/i18n` ^7.3.0, `@wordpress/react-i18n` ^5.3.0 and `@wordpress/url` ^5.3.0.
- Draw the attachment preview's remove control as a round badge around `closeSmall`, since `@wordpress/icons` 21 removes `cancelCircleFilled`.
- Require `@wordpress/icons` ^21.1.0, whose icons are drawn with strokes that take their color from `color` rather than `fill`.
- Remove the unused `autosize` and `@types/autosize` dependencies.
- Depend on `motion`, `framer-motion`'s new name, and import it from `motion/react`.
- Choose the failed-upload notice by whether one file or several failed, so languages with several plural forms no longer show the singular for counts like 21.

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
