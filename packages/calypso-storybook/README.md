# @automattic/calypso-storybook

Default config for Storybook

## Usage

Create a file `./.storybook/main.js` in your package with this content. The config reuses Calypso's `build-tools/vite`, so it works only in a workspace of this repository.

```js
import storybookDefaultConfig from '@automattic/calypso-storybook/vite';
export default { ...storybookDefaultConfig() };
```

Note that the default export must be statically analyzable as an object expression, in order to avoid a [CSF parsing error](https://github.com/storybookjs/storybook/issues/26778) from Storybook.

```js
// ❌ This will cause a CSF parsing error
export default storybookDefaultConfig();
```

It takes `stories`, and `aliases`, a list of Vite `resolve.alias` entries, e.g. `[ { find: /^wpcom-proxy-request$/, replacement: join( import.meta.dirname, 'mock.js' ) } ]`.

CI builds every Storybook that uses this config in one go, with `.storybook/ci`. It finds them by itself, so a new one needs no extra setup. To run the same check: `yarn storybook build -c .storybook/ci`.
