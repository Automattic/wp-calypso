# Changelog

## trunk

- Breaking: Require `@wordpress/api-fetch` ^8.4.1, `@wordpress/base-styles` ^15.3.1, `@wordpress/components` ^45.2.1, `@wordpress/i18n` ^7.4.1, `@wordpress/icons` ^21.2.1, `@wordpress/ui` ^0.29.1 and `@wordpress/url` ^5.4.1.

## 2.0.0

- Breaking: Require `@automattic/i18n-utils` ^2.0.0, which no longer installs `@automattic/calypso-config`.
- When a `manage_subscribers` task comes without a `calypso_path`, link it to the Subscribers tab of the site's wp-admin Newsletter page instead of Calypso's Subscribers screen.
- When a `customize_welcome_message` task comes without a `calypso_path`, open the wp-admin Newsletter page on its Settings tab.
- Add the `@automattic/newsletter-urls` dependency, which builds those links.
- Breaking: Require `@wordpress/api-fetch` ^8.3.0, `@wordpress/base-styles` ^15.2.0, `@wordpress/components` ^45.1.0, `@wordpress/i18n` ^7.3.0, `@wordpress/ui` ^0.28.0 and `@wordpress/url` ^5.3.0.
- Set `color` alongside `fill` on completed and hovered checklist checkmarks and chevrons, so icons drawn with `currentColor` (such as stroke-drawn `@wordpress/icons`) keep their green and accent colors.
- Require `@wordpress/icons` ^21.1.0, whose icons are drawn with strokes that take their color from `color` rather than `fill`.

## 1.3.1

- Update `social-logos` to 3.4.0, which supports React 19 (#114732).

## 1.3.0

- Own the Launchpad data-fetching hooks (`useLaunchpad`, `useSortedLaunchpadTasks`, `updateLaunchpadSettings`, `useLaunchpadDismisser`, and their helpers), moved here from `@automattic/data-stores` ([#114328](https://github.com/Automattic/wp-calypso/pull/114328)).
- Route those requests through a host-supplied client by registering one with `setRequester` ([#114328](https://github.com/Automattic/wp-calypso/pull/114328)).
- Drop the `@automattic/data-stores` dependency, and with it 16 transitive packages including `@automattic/api-core`, `@automattic/calypso-products` and `@automattic/components`. Launchpad fetches the site fields it needs itself ([#114333](https://github.com/Automattic/wp-calypso/pull/114333)).
- Drop the unused `@wordpress/data` and `@wordpress/element` peer dependencies ([#114333](https://github.com/Automattic/wp-calypso/pull/114333)).
- Require `@wordpress/components` ^37.0.0 and `@wordpress/ui` ^0.18.0 ([#112947](https://github.com/Automattic/wp-calypso/pull/112947)).
- Keep the checklist item chevron inline on mobile ([#112779](https://github.com/Automattic/wp-calypso/pull/112779)).

## 1.2.4

- Drop the direct `@automattic/components` dependency, resolving a duplicate/mismatched version in the installed dependency tree ([#111979](https://github.com/Automattic/wp-calypso/pull/111979)).
- Drop unused and trivially-replaceable dependencies ([#111976](https://github.com/Automattic/wp-calypso/pull/111976)).

## 1.2.3

- Declare React 19 compatibility for package consumers (#111721).

## 1.2.1

- Bump the version since the previous 1.2.0 has the wrong package.json dependency versions

## 1.2.0

- Extend `onTaskClick` to support returning `false` to cancel the default task action ([#109434](https://github.com/Automattic/wp-calypso/pull/109434))

## 1.0.0

- Initial release
