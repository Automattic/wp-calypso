# Disallow fallback values for design tokens (`no-token-fallback-values`)

The build adds the generated fallback to every `var( --wpds-* )` reference, using `@wordpress/theme-build-tools`. A fallback written by hand is kept as is, so it drifts from the token's real value. This rule reports them in strings and template literals.

It is the JavaScript counterpart of the Stylelint rule `plugin-wpds/no-token-fallback-values`.

This rule is not part of the `recommended` preset, since it needs a build that adds the fallbacks.

The build can't add a fallback to a token name assembled at runtime, so removing the fallback isn't enough there. Write out the full name of each token instead, for example in a map.

## Rule Details

Examples of **incorrect** code for this rule:

```js
const color = 'var( --wpds-color-stroke-focus, #3858e9 )';
const gap = `var( --wpds-dimension-gap-${ size }, 8px )`;
```

Examples of **correct** code for this rule:

```js
const color = 'var( --wpds-color-stroke-focus )';
const gaps = {
	sm: 'var( --wpds-dimension-gap-sm )',
	md: 'var( --wpds-dimension-gap-md )',
};
const gap = gaps[ size ];
const textColor = 'var( --color-text, #000 )';
```
