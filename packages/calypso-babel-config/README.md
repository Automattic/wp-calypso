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

It exports one preset:

- `presets/default`: default preset used in Calypso

Example:

```js
module.exports = {
	presets: [ '@automattic/calypso-babel-config/presets/default' ],
	plugins: [ 'my-custom-babel-plugin' ],
};
```
