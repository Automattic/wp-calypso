# Changelog

## Unreleased

- Require `gettext-parser` ^4.2.0. The `.pot` files it writes are unchanged.
- Require `oxc-parser` ^0.163.0. The `.pot` files it writes are unchanged.

## 1.0.0

- Initial release. Extracts the same strings as `@automattic/wp-babel-makepot` 1.2.0, with the same CLI options except `--preset`, by parsing files with oxc-parser instead of compiling them with Babel. On Calypso's sources it's about 8 times faster with `--jobs 1` and 6 times faster with `--jobs auto`. Files that don't name a translate function aren't parsed.
- When a `Plural-Forms` header is passed in `headers`, plural strings get one empty `msgstr` per plural form; `wp-babel-makepot` gives a single one.
