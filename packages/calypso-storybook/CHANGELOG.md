# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Removed: The webpack config, which was the package's main export, and its `staticDirs`, `plugins`, `webpackAliases`, `sassPrelude` and `babelCacheDirectory` options. Use `@automattic/calypso-storybook/vite`.
- Added: `@automattic/calypso-storybook/vite`, the config for Storybook's Vite builder. It takes the `stories` option and an `aliases` list of Vite `resolve.alias` entries, and uses the Vite setup from Calypso's `build-tools/vite`.
- Changed: Docgen reads component types with TypeScript 7, from `@typescript/native`, instead of TypeScript 6. Workspaces that use this config must declare `@typescript/native`.

### Added

- Initial release

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
