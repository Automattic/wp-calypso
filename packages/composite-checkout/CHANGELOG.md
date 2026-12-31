# Changelog

## Unreleased

- Fix the "Continue" button in `CheckoutFormSubmit` (shown with `continueToNextIncompleteStep`) displaying errors on a step the shopper hasn't filled in yet. It now validates the step only if the shopper is already on it. Otherwise it scrolls to the step and focuses its first field.
- Breaking: `hasUserInteractedWithSteps` and `setHasUserInteractedWithSteps` are replaced by `stepNumberUserIsWorkingOn` and `setStepNumberUserIsWorkingOn`, which keep track of which step the shopper is working on. (This only affects code that reads the step group's store directly.)
- Remove `propTypes` and the `prop-types` dependency. React 18 no longer warns in development about invalid props passed to the checkout steps and `RadioButton`; React 19 ignored them already.
- Breaking: Require `@wordpress/i18n` ^7.4.1 and `@wordpress/react-i18n` ^5.4.1.

## v2.0.2

- Declare React 19 compatibility for package consumers (#111721).

## v2.0.0

A lot of changes have happened in the last 4 years. You'll probably need to look at the changelog to find details.

## v1.0.0

- Initial release.
