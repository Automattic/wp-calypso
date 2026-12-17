# @automattic/calypso-babel-config

## Config

This package exports the configuration used for Calypso projects in `./babel.config.js`. It is recommended to have your own `babel.config.js` in the root of the project and extend from this one. Example:

```js
const babelConfig = require( '@automattic/calypso-babel-config' );
module.exports = babelConfig();
```

It supports one option:

- `importSource`: string, the module React's automatic JSX runtime imports from. Defaults to the `IMPORT_SOURCE` environment variable, or `react`. Calypso uses `@emotion/react`, for the `css` prop.

```js
const babelConfig = require( '@automattic/calypso-babel-config' );
module.exports = babelConfig( { importSource: '@emotion/react' } );
```

## Presets

It exports two presets:

- `presets/default`: default preset used in Calypso
- `presets/dependencies`: formerly compiled selected NPM dependencies down to the browser targets. It no longer compiles any syntax: for Calypso's targets its output is unchanged, while older targets no longer get modern syntax compiled down. It will be removed.

Example:

```js
module.exports = {
	presets: [ '@automattic/calypso-babel-config/presets/default' ],
	plugins: [ 'my-custom-babel-plugin' ],
};
```

The `default` preset has a `modules` option that specifies whether we want to transpile ESM `import` and `export` statements: `false` (the default) keeps them intact and results in ES modules as output, and `'commonjs'` (or `'cjs'`) transpiles the module to the CommonJS format. Other values throw an error.

```js
module.exports = {
	presets: [ [ '@automattic/calypso-babel-config/presets/default', { modules: 'commonjs' } ] ],
};
```

Another way to set the `modules` option is to set the `MODULES` environment variable to `'esm'` (maps to `false`), `'commonjs'` or `'cjs'`. That's convenient for running Babel from command line, where specifying options for presets (`--presets=...`) is not supported.
