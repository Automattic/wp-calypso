# Disallow replacing `window.location` or writing its URL in tests (`no-fake-window-location`)

jsdom 21 and later make `window.location` and its members non-configurable, so
a test that replaces `window.location` throws, and a test that writes its URL
starts a navigation jsdom doesn't carry out. This rule keeps such tests from
being added while wp-calypso moves to a newer jsdom.

To check a navigation, spy on `browserLocation` from `@automattic/calypso-url`,
which the code under test calls instead of `window.location`. To set the page's
URL, call `window.history.replaceState()`. It can't change the origin: for
another origin, call `jsdom.reconfigure( { url } )`, or set the URL for the
whole file with a `@vitest-environment-options { "url": "…" }` comment. In a
TypeScript test, add `/// <reference types="vitest/jsdom" />` at the top of
the file so `jsdom` is typed. Writing
`window.location.hash` is allowed, since jsdom handles hash changes.

A test that runs in Node rather than jsdom has no `window` of its own: give its
fake `window` a `location` it keeps in a local variable, and change that
variable rather than `window.location`:

```js
const location = { href: '' };
global.window = { location };
location.href = 'https://wordpress.com/plugins';
```

Replacing the whole `window` in a jsdom test, such as with
`vi.spyOn( global, 'window', 'get' )`, also fails on newer jsdom, but this rule
doesn't report it: Node tests assign their own `window` legitimately, and the
rule can't tell the two environments apart.

This rule is not part of the `recommended` preset; it encodes a
wp-calypso-specific policy and is enabled for test files in the repository's
shared config.

## Rule Details

Examples of **incorrect** code for this rule:

```js
Object.defineProperty( window, 'location', { value: { assign: vi.fn() } } );
delete window.location;
window.location = { href: 'https://example.com/' };
window.location.href = 'https://example.com/';
vi.stubGlobal( 'location', { search: '?a=1' } );
vi.spyOn( window.location, 'assign' );
```

Examples of **correct** code for this rule:

```js
vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
window.history.replaceState( null, '', '/setup?flow=onboarding' );
window.location.hash = '#section';
```
