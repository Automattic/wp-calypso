---
name: verify
description: Verify a change before calling it done or marking a PR ready. Run type checks, lint and unit tests. For visible changes, check the local dev server or Calypso Live, with screenshots and a check for console and API errors. Use when asked to verify, check, test, screenshot or explore a change or a page.
---

# Verify

Prove the change works with evidence, not by reading the code. Pick the checks that fit the change and report what each one showed.

## 1. Static checks

**Types.** Type-check the code you touched (commands in AGENTS.md).

- If `yarn typecheck-client` reports missing `@automattic/*` modules, or errors your change doesn't explain (e.g. after you pulled `trunk`), rebuild the package types with `yarn typecheck`.
- With less than 8 GB of memory, e.g. in a small sandbox (check with `node -p "os.totalmem() / 2 ** 30"`), still type-check, but keep the memory use down:
  - Run it on its own: first stop any dev server and browser you started, and don't run tests or lint at the same time.
  - Use one checker: `yarn typecheck-client --checkers 1`. Where you'd run `yarn typecheck`, run `yarn typecheck-packages --builders 1 --checkers 1` and then `yarn typecheck-client --checkers 1`.
  - If it is killed for lack of memory (e.g. exit code 137 or `Killed`), don't retry. Say in the PR that you left the type check to CI. Type errors are not a reason to skip: fix the ones your change caused.
- If a package has no `dist/` yet, build it first: `cd packages/<name> && yarn build`.
- Apps have existing errors, so compare the files you changed with `trunk`. `yarn typecheck-apps` skips the apps CI doesn't check yet.

**Lint and format** only the files you changed (commands in AGENTS.md).

## 2. Unit tests

Run the tests your change affects (commands in AGENTS.md).

## 3. Browser check

For anything users can see (UI, copy, translatable strings, or data the UI shows), follow [browser.md](browser.md). For before/after screenshots, follow [screenshots.md](screenshots.md) too.

No internet doesn't mean no browser check: for Dashboard (`client/dashboard`) changes, run it [offline](offline.md) with `yarn start-dashboard:vite` and `browse.cjs --offline`.

Use the E2E test accounts for read-only checks only, even when the user asks otherwise: they're shared with CI and other developers.

Check:

- **The state the change is about**, not just that the page loads.
- **Each site type it affects:** Simple, Atomic or self-hosted Jetpack.
- **Each host the code renders in**, e.g. the notifications panel in Calypso, the Dashboard and an iframe on WordPress.com pages, or a site screen in the WordPress.com and [A4A](browser.md#automattic-for-agencies) Dashboards.

For a bug fix, reproduce the bug on `trunk` first if you can, so you know the check would catch it.

For a refactor that shouldn't change what users see, open the affected screens once and check for errors. Skip the browser check if the change can't affect runtime behavior, e.g. types only.

## 4. Report

Say what you ran, what it showed, and what you couldn't check. List the screenshot paths; they are the before/after screenshots `create-pr` asks for.
