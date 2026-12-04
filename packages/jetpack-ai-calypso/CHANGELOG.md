## Unreleased

- Breaking: Require `@wordpress/components` ^45.1.0, `@wordpress/data` ^11.3.0, `@wordpress/element` ^10.3.0 and `@wordpress/i18n` ^7.3.0.
- Show the stroke-drawn `caution` icon in the logo generator upgrade nudge, since `@wordpress/icons` 21 removes `cautionFilled`.
- Remove the optional `@babel/runtime` peer dependency. The built package doesn't use it.
- Require `@wordpress/ui` ^0.28.0.
- Require `@wordpress/icons` ^21.1.0, whose icons are drawn with strokes that take their color from `color` rather than `fill`.

## v2.0.1

- Declare React 19 compatibility for package consumers (#111721).

## v2.0.0

- Add initial complete feature

## v1.0.0

- Initial release with basic structure
