## trunk

- Close the popover of the add form's categories info button when the button is pressed again. It closed and reopened at once.
- Breaking: Require `@wordpress/base-styles` ^15.3.1, `@wordpress/components` ^45.1.0, `@wordpress/data` ^11.4.1, `@wordpress/dom` ^5.4.1, `@wordpress/element` ^10.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/primitives` ^5.4.1 and `@wordpress/react-i18n` ^5.4.1.
- Stop depending on `react-popper` and `@popperjs/core`, which the package never imports.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`.

## 0.0.2

- Declare React 19 compatibility for package consumers (#111721).

## 0.0.1

- Initial release
