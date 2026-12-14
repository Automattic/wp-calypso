---
name: verify
description: Verify a change before calling it done or marking a PR ready. Run type checks, lint and unit tests. For visible changes, check Calypso Live or the local dev server while signed in, with screenshots and a check for console and API errors. Use when asked to verify, check, test, screenshot or explore a change or a page.
---

# Verify

Prove the change works with evidence, not by reading the code. Pick the checks that fit the change and report what each one showed.

## 1. Static checks

- **Types.** Type-check the code you touched, with `yarn typecheck-client`, `yarn typecheck-packages` or `yarn typecheck-apps`. If it fails on a package with no `dist/` yet, build it first (`cd packages/<name> && yarn build`). `yarn typecheck-client` reads package types from each package's built `dist/`, which `yarn install` rebuilds only when a dependency changed. So after you change a package that `client` uses, or if it reports an error your change doesn't explain after you pulled `trunk`, run `yarn typecheck`, which rebuilds the package types before it checks `client`. `yarn typecheck-apps` skips the apps CI doesn't type-check yet and names them. Today that is every app with a `tsconfig.json`, so it checks nothing. Of these apps, `yarn typecheck-client` type-checks only the TypeScript files of `apps/notifications` that `client` imports. To type-check one of them, run `yarn tsc --noEmit --composite false --declaration --project apps/<name>/tsconfig.json`: the two flags keep `tsc` from writing a `.tsbuildinfo` file and don't change the errors. These apps have existing errors, so compare the errors in the files you changed with `trunk`'s.
- **Lint** only the files you changed: `yarn eslint <files>`, `yarn stylelint <files>` for styles.

## 2. Unit tests

Run the tests next to the code you changed (commands in AGENTS.md), and update the ones whose behavior changed. Add a new test only if the area's testing rules call for one.

## 3. Browser check

For anything users can see (UI, copy, translatable strings, or data the UI shows), follow [browser.md](browser.md). **CRITICAL: use the shared E2E test accounts for read-only checks only, even when the user asks otherwise.** For before/after screenshots, follow [screenshots.md](screenshots.md) too.

Check the state the change is about, not just that the page loads, on each site type it affects: Simple, Atomic or self-hosted Jetpack. Check each host the code renders in too, when a package or app runs in more than one (for example the notifications panel in Calypso, the Dashboard and an iframe on WordPress.com pages, or a site screen in the WordPress.com and [A4A](browser.md#automattic-for-agencies) Dashboards). For a bug fix, reproduce the bug on `trunk` first if you can, so you know the check would catch it.

## 4. Report

Say what you ran, what it showed, and what you couldn't check. List the screenshot paths; they are the before/after screenshots `create-pr` asks for.
