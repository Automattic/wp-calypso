# Changelog

## Unreleased

### Breaking changes

- Require `@wordpress/components` ^45.2.1, `@wordpress/compose` ^9.4.1, `@wordpress/data` ^11.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/react-i18n` ^5.4.1, `@wordpress/ui` ^0.29.1 and `@wordpress/url` ^5.4.1.
- Remove `Confetti`, and the drawing of it that `Hooray` showed above its children.
- Remove `READYMADE_TEMPLATE_FLOW` and `isReadymadeFlow`. The flow they named has been removed.

### Other changes

- Color the loading wireframe's progress fill with `--wpds-color-background-indicator-neutral`, which `@wordpress/components` 45 and `@wordpress/ui` 0.27 progress bars read.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`.

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
