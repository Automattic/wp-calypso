# Help Center App

Build and deployment layer for the Help Center on Simple and Atomic sites. Most Help Center code lives in `packages/help-center/` — see `packages/help-center/AGENTS.md` for the primary spec.

## Overview

This app takes `@automattic/help-center` and bundles it into 9 separate webpack entry points deployed to `widgets.wp.com/help-center/`. Jetpack enqueues these bundles on various types of websites and pages (editor, wp-admin, logged out pages (/support and /forums))

## Entry Points

| Entry point                             | Context                                      |
| --------------------------------------- | -------------------------------------------- |
| `help-center-gutenberg.js`              | Gutenberg editor (connected)                 |
| `help-center-gutenberg-disconnected.js` | Gutenberg editor (disconnected from Jetpack) |
| `help-center-wp-admin.js`               | wp-admin bar (connected)                     |
| `help-center-wp-admin-disconnected.js`  | wp-admin bar (disconnected from Jetpack)     |
| `help-center-customizer.js`             | Customizer                                   |
| `help-center-logged-out.js`             | Logged-out view                              |
| `help-center-wp-admin-embed.js`         | wp-admin bar (Help Center embedded)          |
| `help-center-gutenberg-embed.js`        | Gutenberg editor (Help Center embedded)      |
| `help-center-app.js`                    | The Help Center's own page (`index.html`)    |

The two `*-embed` entry points don't bundle the Help Center. They show the one that runs on WordPress.com, in a frame or in its own window, and answer the page's code and `?help-center=` links that open it (`embed-launcher.js`; see "Embedded from its own page" in `packages/help-center/AGENTS.md`). In the editor the entry point is the toolbar's Help button, or the admin bar's icon where the admin bar shows there (`gutenberg-entry-point.jsx`). Jetpack loads them on WoA sites behind its `help-center-iframe-popup` feature flag, with `window.helpCenterEmbed` set.

`help-center-app` is the Help Center they show. Unlike the others it builds a page (`index.html`, from `help-center-app.ejs`), bundles what WordPress otherwise provides, and loads its own translations. WordPress.com serves that page as `wordpress.com/widgets/help-center/`.

Each entry point is a standalone JS file in the app root (e.g., `help-center-gutenberg.js`) that imports from `@automattic/help-center` and wires up the environment-specific bootstrap logic.

## Build & Sync Commands

```bash
# Dev build + sync to sandbox (use during development)
cd apps/help-center
yarn dev --sync

# Production build + sync (use before deploying)
cd apps/help-center
NODE_ENV=production yarn dev --sync
```

Both commands use `calypso-apps-builder` to compile webpack bundles and sync them to `widgets.wp.com/help-center/` on your sandbox.

## Sandbox Testing

1. Sandbox `widgets.wp.com` (the sites themselves do not need sandboxing).
2. Run `yarn dev --sync` from `apps/help-center/`.
3. Visit any Simple or Atomic site.
4. Open the Help Center and verify your changes.

## Deployment

1. Connect to your sandbox and run: `install-plugin.sh hc --release`
2. Merge the PR.
3. Deploy wpcom: `deploy wpcom`

This deploys the Help Center bundles and language files for Jetpack consumption (and to then serve it via widgets).

## PR Guidelines

For PRs that **only** touch `apps/help-center/` (build config, entry point wiring):

```markdown
## How to Test

1. Sandbox `widgets.wp.com` (the sites themselves do not need sandboxing).
2. Run `cd apps/help-center && yarn dev --sync`.
3. Visit any Simple or Atomic site.
4. Open the Help Center and verify it loads and functions correctly.
```

For PRs that also touch `packages/help-center/`, follow the PR guidelines in `packages/help-center/AGENTS.md` instead (which includes both Calypso and Simple/Atomic testing).
