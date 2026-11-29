# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Changed: Resolve `exports` with webpack's default conditions plus `calypso:src`, instead of a fixed list that included `require`. Imports of packages that list `require` before `import`, such as `date-fns` and `framer-motion`, now get their ES module build, which can be tree-shaken, and the `browser`, `development` and `production` conditions now apply. `import` stays in the list, so a CommonJS dependency's `require()` still shares a package's ES module build, as before.
- Remove the loose-mode class-properties, private-methods and private-property-in-object Babel plugins, a Storybook 6 workaround. Class fields now compile as in the app's Babel config.

### Added

- Initial release

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
