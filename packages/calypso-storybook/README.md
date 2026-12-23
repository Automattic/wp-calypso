# @automattic/calypso-storybook

Default config for Storybook

## Usage

Create a file `./.storybook/main.js` in your package with this content:

```js
const storybookDefaultConfig = require( '@automattic/calypso-storybook' );
module.exports = { ...storybookDefaultConfig() };
```

Note that the default export must be statically analyzable as an object expression, in order to avoid a [CSF parsing error](https://github.com/storybookjs/storybook/issues/26778) from Storybook.

```js
// ❌ This will cause a CSF parsing error
module.exports = storybookDefaultConfig();
```

### Vite

To build with Vite instead of webpack, import the config from `@automattic/calypso-storybook/vite`. It reuses Calypso's `build-tools/vite`, so it works only in a workspace of this repository.

```js
import storybookViteConfig from '@automattic/calypso-storybook/vite';
export default { ...storybookViteConfig() };
```

It takes `stories`, and `aliases`, a list of Vite `resolve.alias` entries, e.g. `[ { find: /^wpcom-proxy-request$/, replacement: join( import.meta.dirname, 'mock.js' ) } ]`.
