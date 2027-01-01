## Unreleased

- `setTrackingPrefs` sets the consent cookie on the root domain of the configured `hostname`, so subdomains such as wp-admin on `*.wordpress.com` share it.
- Read the `_ut`, `_ui` and `_tkl` URL parameters with `URLSearchParams`, so a malformed percent-escape no longer throws.
- `initializeAnalytics` resolves instead of rejecting when both `w.js` and `/nostats.js` fail to load.

## 1.1.4

- Update CCPA state list to include Florida, Kentucky, Maryland, Minnesota, Nebraska, New Hampshire, and Rhode Island.

## 1.1.3

- Add "Remote Data Blocks" in the list of allowed sources.

## 1.1.2

- Add additional 8 US states to the list of CCPA regions (DE, IN, IA, MT, NJ, OR, TN, TX).

## 1.1.1

- Improved user privacy according to cookie banner preferences

## 1.1.0

- Add alias user general function to tracks

## 1.0.0-alpha.1

- Initial version of Calypso Analytics handling Tracks events
