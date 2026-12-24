# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Removed: The webpack config, which was the package's main export, and its `staticDirs`, `plugins`, `webpackAliases`, `sassPrelude` and `babelCacheDirectory` options. Use `@automattic/calypso-storybook/vite`.
- Added: `@automattic/calypso-storybook/vite`, the config for Storybook's Vite builder. It takes the `stories` option and an `aliases` list of Vite `resolve.alias` entries, and uses the Vite setup from Calypso's `build-tools/vite`.
- Changed: Docgen reads component types with TypeScript 7, from `@typescript/native`, instead of TypeScript 6. Workspaces that use this config must declare `@typescript/native`.
- Changed: The `babel` hook returns Calypso's Babel config alone, instead of adding it to the config earlier presets returned. Storybook's only addition was an override that compiled story files down to Chrome 100, Safari 15 and Firefox 91 with `@babel/preset-env`, which Calypso no longer installs, so story files now compile like the rest of Calypso. A `babelDefault` from another preset is no longer kept.
- Changed: Stop silencing Sass's `mixed-decls` deprecation. `sass-embedded` 1.92 and later removed it and warn that silencing it is obsolete.
- Removed: The `react-docgen-typescript` options and prop filter. Storybook 11 builds prop tables on the server and ignores them.
- Changed: Resolve `exports` with webpack's default conditions plus `calypso:src`, instead of a fixed list that included `require`. Imports of packages that list `require` before `import`, such as `date-fns` and `framer-motion`, now get their ES module build, which can be tree-shaken, and the `browser`, `development` and `production` conditions now apply. `import` stays in the list, so a `require()` of a package that lists `import` first still gets its ES module build. A package that lists `require` first now gives `import` and `require()` different builds, so code that both imports and `require()`s it bundles two copies.
- Remove the loose-mode class-properties, private-methods and private-property-in-object Babel plugins, a Storybook 6 workaround. Class fields now compile as in the app's Babel config.

### Added

- Initial release

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
