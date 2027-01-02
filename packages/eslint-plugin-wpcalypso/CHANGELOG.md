#### Unreleased

- `i18n-no-variables` checks every option of a `translate()` call. It stopped after the first option, so a variable in a later one, such as `context` after `comment`, wasn't reported.
- Breaking: Minimum Node version is now 22.22.2 in 22.x, or 24.15.0 (formerly 14.21.3), as `eslint-plugin-jsdoc` 65 requires.
- Breaking: Updated peer dependency `eslint-plugin-jsdoc` to 65.3.4 and `eslint-plugin-react-hooks` to 7.1.1. `jsdoc/check-param-names` now also checks the properties of object-typed parameters.
- Turned off the rules `eslint-plugin-jsdoc` added to its recommended config after v50: `escape-inline-tags`, `reject-any-type`, `reject-function-type`, `require-throws-type`, `require-yields-type` and `ts-no-empty-object-type`.
- Breaking: Requires ESLint 10.13 or later in 10.x. The presets are flat config only: `recommended` and `react`. The eslintrc presets `plugin:wpcalypso/recommended` and `plugin:wpcalypso/react` are removed, since ESLint 10 can't load eslintrc; stay on 8.x to keep using them. Scope the presets to your JavaScript files with `files` and `extends`, as the README shows.
- Breaking: The presets use ESLint's own parser instead of `@babel/eslint-parser`, which is no longer a peer dependency, so they no longer need a Babel config. Set your own parser after them for Flow, TypeScript or proposal syntax; `@babel/eslint-parser` needs version 8 on ESLint 10. With ESLint's parser, `no-undef` also reports undefined JSX components, as `react/jsx-no-undef` does; `no-use-before-define` also counts JSX references, so a component that renders one declared below it with `const` is reported; built-in globals now include those added after ES2015, such as `globalThis`; and a top-level `return` is a parse error in `.js` and `.mjs` files, which ESLint lints as ES modules.
- Breaking: The presets use `@eslint/js` 10's recommended rules, a new dependency, so they also report `no-unassigned-vars`, `no-useless-assignment` and `preserve-caught-error`. `comma-dangle` still doesn't check function arguments and parameters.
- Breaking: `react` no longer turns on `react/jsx-curly-spacing` and `react/jsx-tag-spacing`, which crash on ESLint 10. Prettier covers `jsx-tag-spacing`; for the spaces inside JSX braces that `jsx-curly-spacing` enforced, use wp-prettier or `@stylistic/jsx-curly-spacing`.
- The `i18n-ellipsis` and `jsx-async-load-require-top-level` rules use `context.sourceCode` instead of `context.getSourceCode()`, which ESLint 10 removed.
- The presets give `eslint-plugin-inclusive-language`'s rule `context.getSourceCode()`, which ESLint 10 removed, so don't register that plugin yourself next to them. `new-cap` allows `new this.constructor()`, which ESLint 10 started reporting.

#### v8.0.0 (2023-09-14)

- Breaking: Updated peer dependency `eslint-plugin-jsdoc` to 46.5.1, which
  may result in more rule violations which were not previously detected.
- Breaking: Minimum node version is now 14.21.3 (formerly 14.0.0).
- Breaking: Minimum eslint version is now 8.48.0 (formerly >=8.6.0).
- Enhancement: Added rule `wpcalypso/i18n-translate-identifier`.
- Enhancement: Added rule `wpcalypso/i18n-unlocalized-url`.
- Fix: Fixed spread operator error.

#### v7.0.0 (2022-01-24)

- Breaking: For JSDoc types like `{object}`, prefer capitalized variants to match
  the WordPress coding style. (Like `{Object}`.) Violations are autofixable. You
  can override this by setting `settings.jsdoc.preferredTypes.object` to 'object'
  in your eslint config.
- Breaking: Updated peer dependency `eslint-plugin-jsdoc` to v39.6.7, which includes
  fixes to some JSDoc rules like `jsdoc/require-returns-check`. This may result
  in more rule violations which were not previously detected.
- Breaking: Require at least NodeJS 14, since dependencies dropped support for older versions.
- Enhancement: The `jsdoc/check-types` rule now sets `unifyParentAndChildTypeChecks`
  to true to enforce `preferredTypes` on unions as well (e.g. `{string | Object}`).

#### v6.1.0 (2022-08-24)

- Add missing optional peer dependency on `eslint-plugin-react`.
- Mark the peer dependency on `eslint-plugin-react-hooks` as optional to match that on `eslint-plugin-react`.
- Update `jsx-classname-namespace` rule to check only for BEM convention.

#### v6.0.0 (2022-05-13)

- Breaking: Migrated from `babel-eslint` to `@babel/eslint-parser`. This requires `@babel/core` to be
  installed (added as a `peerDependency` to this package) and a valid Babel configuration file to exist.
- Breaking: Deleted `import-docblock` rule. Consumers can migrate to [@wordpress/dependency-group](https://github.com/WordPress/gutenberg/blob/trunk/packages/eslint-plugin/docs/rules/dependency-group.md), which is a more complete implementation of the same code style.

#### v5.1.0 (2020-12-14)

- Absorb package `eslint-config-wpcalypso`

#### v5.0.0 (2020-07-23)

- Breaking: Removed rule [`import-no-redux-combine-reducers`](docs/rules/import-no-redux-combine-reducers.md)
- Enhancement: `jsx-classname-namespace` understands Storybook `index.stories.js` files and treats them as root files
- Enhancement: `import-docblock` now supports WordPress dependencies.

#### v4.1.0 (2019-05-07)

- Enhancement: `jsx-classname-namespace` doesn't limit classnames without suffix to root elements
- Enhancement: `jsx-classname-namespace` accepts both file and directory name when validating class name
- Enhancement: `i18n-ellipsis` rule updated to catch usage in @wordpress/i18n functions

#### v4.0.2 (2018-08-10)

- General: Updated Mocha from 3.0.2 to 5.2.x
- General: Refreshed package-lock.json

#### v4.0.1 (2017-10-13)

- Fix: i18n-ellipsis: Running the fixer for this rule no longer incorrectly removes quotes

#### v4.0.0 (2017-09-07)

- Breaking: Upgraded ESLint from 3.x to 4.x. [See v4.0.0 Migration Guide](https://eslint.org/docs/user-guide/migrating-to-4.0.0)

#### v3.4.1 (2017-08-03)

- Fix: i18n-named-placeholders: Resolve error thrown if `translate` has no arguments

#### v3.4.0 (2017-05-26)

- New Rule: [`redux-no-bound-selectors`](docs/rules/redux-no-bound-selectors.md)

#### v3.3.0 (2017-05-25)

- New Rule: [`import-no-redux-combine-reducers`](docs/rules/import-no-redux-combine-reducers.md)

#### v3.2.0 (2017-04-11)

- Updated: jsx-classname-namespace: New "rootFiles" option to specify files in which components are to be considered as root (defaults to "index.js", "index.jsx") ([#34](https://github.com/Automattic/eslint-plugin-wpcalypso/pull/34), thanks @bperson)
- Updated: jsx-classname-namespace: Improved error messaging for root components in non-root files

#### v3.1.1 (2017-04-08)

- Fix: added a documentation link to the `i18n-no-this-translate` error message

#### v3.1.0 (2017-01-26)

- New rule: [`post-message-no-wildcard-targets`](docs/rules/post-message-no-wildcard-targets.md)

#### v3.0.2 (2016-10-24)

- Fix: `import-docblock` less strict with matched docblocks (case insensitive, trailing spaces)

#### v3.0.1 (2016-10-21)

- Fix: Resolve issue where `i18n-no-collapsible-whitespace` may result in an error when text cannot be determined

#### v3.0.0 (2016-10-21)

- Breaking: Removed `no-lodash-import` rule in favor of using [`babel-plugin-lodash`](https://github.com/lodash/babel-plugin-lodash) to transform root Lodash imports
- Breaking: Removed `i18n-no-newlines` rule in favor of using `i18n-no-collapsible-whitespace`, which warns for a superset of whitespace issues
- New rule: [`import-docblock`](docs/rules/import-docblock.md)
- New rule: [`i18n-no-this-translate`](docs/rules/i18n-no-this-translate.md)
- Fix: `jsx-classname-namespace` will not allow underscores except as separator after namespace

#### v2.0.0 (2016-08-24)

- Breaking: Required Node version increased from >=0.10.x to >=4.x ([see ESLint 3.0.0 migration guide](http://eslint.org/docs/user-guide/migrating-to-3.0.0))
- Fix: `jsx-classname-namespace` can accurately validate elements assigned to variables within render ([#21](https://github.com/Automattic/eslint-plugin-wpcalypso/pull/21))
- Fix: `yarn test` is now run synchronously so it exits with a non-zero code on failure
- Fix: Replace ES2015 variable (`let`) declarations to accommodate older Node versions
- Fix: Remove unintended debugging statement from i18n-no-newlines rule
- Fix: jsx-classname-namespace will now correctly identify index components in Windows environments ([#18](https://github.com/Automattic/eslint-plugin-wpcalypso/pull/18))
- General: Add `files` to `package.json` to omit files relevant only for development
- General: Use shared configuration for linting (yo dawg, i herd you like ESLint rules...) ([#22](https://github.com/Automattic/eslint-plugin-wpcalypso/pull/22))
- General: Updated ESLint from 2.x to 3.x

#### v1.4.1 (2016-08-12)

- Add: String template support for all rules

#### v1.4.0 (2016-07-29)

- Add: i18n-no-newlines: Warn on newlines in translatable text

#### v1.3.3 (2016-06-28)

- Fix: jsx-classname-namespace: Only consider components in index.js(x) as being eligible for root export
- Fix: jsx-classname-namespace: Ensure child component isn't exactly equal to namespace prefix

#### v1.3.2 (2016-06-23)

- Fix: jsx-classname-namespace: Skip validation on render call expressions (ReactDOM.render)
- General: Upgrade ESLint (^1.10.3 to ^2.13.1) and babel-eslint (^5.0.0-beta6 to ^6.1.0)
- General: Add `yarn run lint` npm script, included in `yarn test`

#### v1.3.1 (2016-06-17)

- Fix: jsx-classname-namespace: JSX child expressions should not be considered root elements

#### v1.3.0 (2016-06-16)

- New rule: [`jsx-classname-namespace`](docs/rules/jsx-classname-namespace.md)

#### v1.2.0 (2016-06-09)

- New rule: [`jsx-gridicon-size`](docs/rules/jsx-gridicon-size.md)

#### v1.1.4 (2016-06-09)

- Fix: i18n-no-variables should allow ES2015 template literal strings as long as there are no interpolated variables

#### v1.1.3 (2016-03-08)

- Fix: i18n-named-placeholders: Account for escaped percentage
- Fix: Extract callee from MemberExpression (e.g. `this.translate`, `i18n.translate`)

#### v1.1.2 (2016-03-08)

- Fix: i18n-no-variables: Account for options passed as first argument

#### v1.1.1 (2016-03-08)

- Fix: Include missing credits for regular expression adaptation

#### v1.1.0 (2016-03-08)

- New rule: [`i18n-ellipsis`](docs/rules/i18n-ellipsis.md)
- New rule: [`i18n-no-variables`](docs/rules/i18n-no-variables.md)
- New rule: [`i18n-no-placeholders-only`](docs/rules/i18n-no-placeholders-only.md)
- New rule: [`i18n-mismatched-placeholders`](docs/rules/i18n-mismatched-placeholders.md)
- New rule: [`i18n-named-placeholders`](docs/rules/i18n-named-placeholders.md)
