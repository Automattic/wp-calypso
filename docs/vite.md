# Vite dev server

`yarn start:vite`, `yarn start-dashboard:vite`, `yarn start-jetpack-cloud:vite` and `yarn start-a8c-for-agencies:vite` start the same Express server as `yarn start`, `yarn start-dashboard`, `yarn start-jetpack-cloud` and `yarn start-a8c-for-agencies`, but Vite serves the JavaScript and CSS in place of webpack. Vite doesn't bundle in development: it transforms each module when the browser asks for it, so the server is ready in seconds and edits show up without a rebuild. Production builds still use webpack, and `yarn start` stays on webpack.

```bash
yarn start:vite
yarn start-dashboard:vite
yarn start-jetpack-cloud:vite
yarn start-a8c-for-agencies:vite
```

`yarn start:vite` serves all of Calypso, like `yarn start`, including the dotcom Dashboard on `http://my.localhost:<port>` and the A4A Dashboard on `http://my.a4a.localhost:<port>`. `yarn start-dashboard:vite` serves the dotcom Dashboard on `http://my.localhost:<port>` and the A4A Dashboard on `http://my.a4a.localhost:<port>`, plus the classic flows the Dashboard links into: Stepper (`/setup`), signup (`/start`), checkout and A4A signup. A4A sign-in only works on port 3000.

`yarn start-jetpack-cloud:vite` serves Jetpack Cloud on `http://jetpack.cloud.localhost:3000`, and `yarn start-a8c-for-agencies:vite` serves A4A on `http://agencies.localhost:3000`. Like their webpack counterparts, both need port 3000 for sign-in: run them with `PORT=3000` in a worktree, which otherwise gets a port of its own.

### Known differences

- Logged-out, server-rendered pages such as `/themes` and `/log-in` stay blank for a moment, apart from the page background and the environment badge. The server links only the global stylesheet and a section's styles arrive with its JavaScript, so the Document hides the server-rendered markup until the client has them. The markup shows unstyled instead if the page throws or an entry fails to load first, or if the client hasn't rendered 10 seconds after the entries ran. With webpack, it shows styled from the first paint.

## How it works

- `build-tools/vite/start.mjs` takes the config env (`development`, `dashboard-development`, `jetpack-cloud-development` or `a8c-for-agencies-development`), checks the Node version, builds the workspace packages and `public/` when they're missing, builds the Node server with Vite (`build/server-vite.cjs`) and starts it. It skips the rest of `yarn start`, e.g. `build-css` and `calypso-doctor`.
- `client/server/bundler/vite.js` runs Vite in middleware mode inside Express, sharing its HTTP server for hot updates, and tells the server which files each entry loads, including the `?direct` stylesheets a server-rendered page needs before its scripts run.
- The Vite configuration lives in `build-tools/vite/`: `base.mjs` is shared with Vitest, `dev.mjs` mirrors the browser side of `client/webpack.config.js` (including the sections loader, with the sections the server config enables), and `server.mjs` mirrors `client/webpack.config.node.js`.
- The first page load after a dependency change takes longer while Vite pre-bundles dependencies into `.cache/vite/<config env>`. Delete that folder if a dependency looks stale.

## Checking for drift from webpack

While the repo has both webpack and Vite, their configurations have to resolve modules the same way, and code that only works with one of them can slip in. `yarn vite-check`, part of the "Unit tests" build, uses the Vite configuration of `yarn start:vite`, so every entry and section. It fails on:

- a module that doesn't transform, and webpack-only code that survives the transform: `require.context()`, `module.hot`, `require()` in ES modules, `import()` of a template literal and `process.env.X` without a define;
- an import in first-party code that Vite resolves to a different file than webpack's resolver, and a file webpack loads once that Vite loads as two modules;
- a package that first-party code imports at more than one version. Vite's dependency optimizer gives every importer the same install, where webpack resolves the nearest one.

If a change trips it on purpose, add the file, package or finding to `build-tools/vite/check-allowed.mjs`, with the reason.

It doesn't check the code inside dependencies, so it doesn't catch CommonJS that breaks in strict mode, which Vite's ES module output always is. In a Vite production build, an assignment to an undeclared variable in a CommonJS dependency builds without a warning and throws a `ReferenceError` at runtime. A free `global` works, through the define, and a direct `eval()` warns at build time and runs with strict semantics.
