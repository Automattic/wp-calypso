## Unreleased

### Breaking Changes

- `Badge`: Remove component. Use `Badge` from `@wordpress/ui` instead.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`.
- Require `@wordpress/ui` ^0.29.1, `@wordpress/element` ^10.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/primitives` ^5.4.1 and `@wordpress/base-styles` 15.3.1.

### Enhancements

- `DateCalendar` and `DateRangeCalendar`: Replace `react-day-picker` 9 with version 10, under its new name `@daypicker/react`. When you control `month`, keyboard focus now moves to a visible day if the focused day is no longer shown. If you apply `onMonthChange` late or ignore it, focus can land on the first day of the month.
- Build the package with tsdown instead of tsup. Its entry points, formats and types are unchanged. `dist` no longer has `index.css.map` or the `_tsup-dts-rollup` declaration files, which the package's `exports` didn't include, and has declaration maps instead.

### Bug Fixes

- Type declarations no longer import `@storybook/react`, which the stories' types pulled in.
- `index.css` can no longer end with a duplicated source map fragment, which happened when its two builds wrote the file at the same time.

## 2.0.0

### Breaking Changes

- `Icon`: Remove component. Use `Icon` from `@wordpress/ui` instead.

### Enhancements

- `Stepper`, `VerticalStepper`, `HorizontalStepper`: Add Stepper component suite with vertical and horizontal orientations, step indicators, linear flow support, and accessible ARIA semantics ([#111036](https://github.com/Automattic/wp-calypso/pull/111036)).
- Remove the unused `@wordpress/compose` dependency from the published package metadata.

## 1.0.3

- Declare React 19 compatibility for package consumers (#111721).

## 1.0.2

### Enhancements

- `DateCalendar` and `DateRangeCalendar`: Ensure proper stacking context and background to support pseudo-element selection styles ([#104401](https://github.com/Automattic/wp-calypso/pull/104401)).

## 1.0.1

### Bug Fixes

- I18n: Replace `@wordpress/react-i18n` with `@wordpress/i18n` package to avoid missing dependency issue when used in WordPress ([#104325](https://github.com/Automattic/wp-calypso/pull/104325)).

## 1.0.0

### Enhancements

- `Badge`: Add component (forked from `@wordpress/components`) ([#104187](https://github.com/Automattic/wp-calypso/pull/104187)).
- `DateCalendar` and `DateRangeCalendar`: Add components ([#104224](https://github.com/Automattic/wp-calypso/pull/104224)).
