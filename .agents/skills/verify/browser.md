# Browser check

`scripts/browse.cjs` drives headless Chromium against a local dev server or a hosted build, logged in as a WordPress.com user, and reports what the page shows. Use it by default. Drive a browser yourself ([Other browsers](#other-browsers)) only when the user asks for one, when the check needs a long interactive session, or when `browse.cjs` can't log in.

## Choosing where to test

Use the first that can show what you need to check:

1. **A dev server that already serves this checkout**, with or without a PR. Run `browse.cjs` on a local path to find out. Don't wait for a preview to repeat a check that passed locally on the same code.
2. **Production**, to reproduce a bug that is already deployed.
3. **[Calypso Live](#calypso-live)**, when a PR is open or you were asked to open one, and `browse.cjs` reported that no dev server serves this checkout. Being asked to open a draft doesn't defer a check you can run now. Run the static checks and unit tests before opening the PR, and the browser check once the draft's preview is built, before marking it ready. Never open a PR, or ask for one, just to get a preview.
4. **A new dev server**, e.g. when there is no PR, or the check needs a flag only the local config turns on. **Don't start one without asking**: it takes several GB of memory and can crash the user's machine. Ask whether they want to start it, have you start it, or skip the browser check. Only when [no one can answer](#running-unattended), start it yourself.

**When nothing can reach WordPress.com**, e.g. in a sandbox with no network access, none of these can log in: check the Dashboard [offline](#offline) instead.

## Accounts

- **E2E test accounts (default).** Shared accounts from the E2E secrets: the ones in the tables below, or `automatticForAgenciesUser` for [A4A](#automattic-for-agencies). Pick one with `--as <name>`.
- **The user's own account** (`--as me`, or their Chrome). Only when the user asks for it, or for a check that changes anything (below). Never take PR screenshots with it.
- **A made-up account** (`--offline`). Only when nothing can reach WordPress.com: see [Offline](#offline).

> [!CAUTION]
> **CRITICAL: the E2E test accounts are shared with CI and other developers. Use them for read-only checks only, even when the user asks. The only exception is the [A4A sign-in](#automattic-for-agencies) that `browse.cjs` does itself.** Don't save, publish, install, delete or buy anything, submit a form, or send a `POST`, `PUT` or `DELETE` request, in any browser or `--eval`. The exception is a write that [`stub.write()`](#stubbing-responses) answers: it never leaves the browser.
>
> `browse.cjs` blocks every request but `GET`, `HEAD` and `OPTIONS` for a test account, and lists them under `blocked writes`. Some pages send writes on their own, e.g. saving preferences: that's expected. A blocked write from your own `--eval` means the check needs a change: use one of the options below instead of working around the block. When the page needs a blocked request, e.g. a `POST` that only validates, it may show an error state: say so in the report.

**When a check needs a change**, use the user's own account and a site they choose: only a real change shows how the backend responds. Ask the user for it, and offer [stubbed responses](#stubbing-responses) on a test account as the alternative. On their account:

- **A change to a site**, e.g. its settings, content or plugins: ask which of their sites to test on and use only that one. Put its slug in the URL, since `{site}` only works for test accounts.
- **A change to the account**, e.g. profile, notification or privacy settings: test on the account itself.
- Note each setting's value before you change it and set it back afterwards, and ask before anything you can't undo, such as a purchase or a deletion.

**When no test account is in the state a check needs**, e.g. a site with a domain, ask whether to use the user's own account or stubbed responses. Use stubbed responses for PR screenshots, which never use the user's own account.

**Check each site type the change affects**, e.g. when the code branches on `isAtomic`, `isJetpack`, hosting features or plans: `--as defaultUser,atomicUser,jetpackRemoteSiteUser`.

| Site type           | Account                 |
| ------------------- | ----------------------- |
| Simple              | `defaultUser`           |
| Atomic              | `atomicUser`            |
| Self-hosted Jetpack | `jetpackRemoteSiteUser` |

**For a site in a particular state**, use these. Names can mislead, so check the site overview when the state matters.

| State                                          | Account                       |
| ---------------------------------------------- | ----------------------------- |
| Simple site on the Free plan                   | `simpleSitePersonalPlanUser`  |
| Simple site whose free trial has ended         | `simpleSiteFreePlanUser`      |
| Atomic site on the Commerce plan (WooCommerce) | `jetpackAtomicEcommPlanUser`  |
| Atomic site on the previous WordPress version  | `jetpackAtomicWpPreviousUser` |
| Atomic site that is Coming soon                | `jetpackAtomicPrivateUser`    |
| P2                                             | `p2User`                      |

The `jetpackAtomic…` sites run a pre-release Jetpack. Avoid accounts named for a login method (Apple, Google, GitHub, SMS, TOTP) or a pre-release editor (Edge, Nightlies), and `i18nUser`, whose language the E2E tests change.

**No test account owns a domain**, so a domain screen needs the user's own account or stubbed responses, as above.

## Stubbing responses

Stub responses to show a state no test account is in, or the result of a change without making it, when the user prefers that to their own account or no one can answer. Pass `--stub` (or `--stub-file`) with code that runs before the page loads, with two functions in scope:

- **`stub( pattern, edit, { status } )`** changes a read. `edit` gets the real response's data, without its `http_envelope` wrapper, and changes it in place or returns new data. The response then succeeds, even if the real one failed, e.g. with a 403 for a made-up domain (use a reserved one, such as `example.com`); pass `status` to stub an error instead.
- **`stub.write( pattern, reply, { status } )`** answers a write in the browser, so it never reaches the server. `reply` gets the parsed request body and returns the response data. Writes that no `stub.write` matches are still blocked for test accounts.

The stub code runs in Node, not in the page, so its variables last for the whole run, across page loads. Keep state in one to make a read return what a write saved:

```js
// The endpoint is a placeholder: use the request you found with --log-requests.
const endpoint = /\/wpcom\/v2\/sites\/\d+\/example-setting/;
let saved;
await stub( endpoint, ( data ) => saved ?? data );
await stub.write( endpoint, ( body ) => {
	saved = { ...body };
	return saved; // Return what the real call returns.
} );
```

- **Find the requests** first with `--log-requests <regex>`.
- **Take the shape of the data** from the API types in `packages/api-core/src`, or from the fixtures in the feature's unit tests, and return what the real call returns. Change only what the state needs.
- **Stub what the screen reads besides the data you change**: an error from a read you didn't stub comes from the made-up state, not from your change. E.g. a screen under `/domains/<name>` needs `/rest/v1.2/domain-details/<name>/`, typed as `Domain` in `domain/types.ts`, and `client/dashboard/utils/domain-permissions.ts` says which of its fields each screen checks.
- **The report lists each `stubbed write` with its body**: that's the evidence of what the app would send.
- **Report which checks used stubs** and what that leaves unverified, such as how the backend really responds.

## Offline

`--offline` checks the local WordPress.com Dashboard without any network access, e.g. in a sandbox that can reach only `localhost`. It signs in as a made-up user, answers API reads from `scripts/offline-fixtures.mts`, and aborts every other request that isn't to the dev server. Use it only when nothing can reach WordPress.com: everything it shows comes from fixtures and stubs, so it says nothing about how the backend responds.

```bash
yarn start-dashboard:vite
node .agents/skills/verify/scripts/browse.cjs /sites/offlinesimple.wordpress.com --offline
```

- **Only the WordPress.com Dashboard** (`my.localhost`) works offline. If the check needs Classic, A4A or a hosted build, skip it and report it as not done, with the reason.
- **Start the dev server with `yarn start-dashboard:vite`**: it needs no network, and uses less memory than `yarn start`.
- **The made-up account** has a Simple site on the Free plan, `offlinesimple.wordpress.com`, and an Atomic one on Business, `offlineatomic.wpcomstaging.com`. Their capabilities and plan features are the ones the API reports for those plans. `{site}` and `--as` don't work offline.
- **The fixtures cover what every screen reads**, the Sites list and each site's overview. Reads a site type isn't allowed fail as they do on WordPress.com, e.g. a 403 for a Simple site's staging sync state. Every experiment is in control.
- **Stub the rest of what your screen reads** with `--stub`, as in [Stubbing responses](#stubbing-responses). Offline, `edit` gets the fixture's data, or `undefined` when no fixture matches, so return the whole response. Answer writes with `stub.write()`; the others are blocked.
- **The report adds `unstubbed reads`**, which got a 404, and **`blocked hosts`**. Stub the reads the screen needs. The Help Center's `/wp-admin/rest-proxy/` read can't be answered offline: ignore it.
- **A stub in the wrong shape fails silently**: a part of the screen that stays loading, with no unstubbed read, usually means a query threw on the data. Take the shape from `packages/api-core/src`, as for any stub.
- **Add a fixture** only for a read that most screens make, and keep the rest in your `--stub`. Type it as the response its `@automattic/api-core` fetcher reads, take its values from the same read on a test account (`--log-requests`, read-only), and type-check it with `yarn tsc --build .agents/skills/verify/scripts`. Some `api-core` types require fields the API doesn't send, such as `feed_ID` on a site: keep them, or leave a field out with `Omit<>` when sending it would change what the screen shows.
- **Report the check as offline**, and what that leaves unverified.

## Automattic for Agencies

The A4A Dashboard (`client/dashboard/app-a4a`) needs an account with an agency, so on A4A URLs `browse.cjs` uses `automatticForAgenciesUser` unless you pass `--as`. Other test accounts get sent to signup or stopped at an approval screen.

- **Locally**, pass the full URL, since a bare path opens the WordPress.com Dashboard.

  ```bash
  node .agents/skills/verify/scripts/browse.cjs 'http://my.a4a.localhost/sites/{site}'
  ```

- **On Calypso Live**, use the bot's “Automattic for Agencies Dashboard” link.
- **In production**, use `https://agencies-beta.automattic.com`: `https://agencies.automattic.com` serves the older A4A app (`client/a8c-for-agencies`), not the Dashboard.
- **Check A4A too when you change something it shares with the WordPress.com Dashboard**, such as a site screen, `client/dashboard/components` or the app shell.
- **WordPress.com asks to approve A4A in every new browser.** `browse.cjs` approves it for `automatticForAgenciesUser` and saves the token with the session. This sign-in step is the only exception to the read-only rule: never approve an app yourself, or for another account. `--as me` can't get past this screen locally, so use Claude in Chrome for the user's own account.
- **For a state the account isn't in**, such as an agency that is in review or was rejected, [stub the response](#stubbing-responses).

## Setup

### Dev server

`browse.cjs` finds this checkout's dev server, or stops if none is running. Then go back to [Choosing where to test](#choosing-where-to-test) instead of starting one.

- **To start one**, once the user agrees, run `yarn start`, in the background with the Node version in `.nvmrc`. The first build takes several minutes; rerun the script until it gets past it.
- **When `browse.cjs` says to start `yarn start-dashboard:vite`**, on a machine with too little memory for `yarn start` or no network, start that instead, and check only the WordPress.com Dashboard. If the check needs another app, skip it and report it as not done, with the reason.
- **Never use another checkout's server**: it runs that checkout's code. If one is running, say so when you ask, since a second one adds to its memory use.
- **On `EADDRINUSE`**, put the same free port in front of both commands, e.g. `PORT=3100 yarn start`.
- **Stop a server you started** once your checks are done. Never stop, restart or take the port of one you didn't start.
- **Browse any server that serves this checkout**, whoever started it: the rule above is about controlling a server, not using it.

### Logging in

`browse.cjs` logs in to the test accounts itself and reuses their saved sessions, so run it before assuming the login needs the user, and ask only after it fails. In a new git worktree it can fail until you run `.agents/skills/verify/scripts/setup-test-accounts.sh`, after `yarn install`: run it yourself there, since it copies the secrets from another checkout without asking for the key. In the main checkout, leave that script to the user unless you're [running unattended](#running-unattended).

If the login still fails, or the script stops with `No key entered.`, ask the user to pick one of these, with your question tool if you have one (`AskUserQuestion` in Claude Code):

| Offer                                                             | What the user runs                                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A headless Playwright browser, logged in as a shared test account | `.agents/skills/verify/scripts/setup-test-accounts.sh`, in their own terminal so the key stays private |
| A headless Playwright browser, logged in as the user              | `! node .agents/skills/verify/scripts/auth.cjs me` (the `!` is for Claude Code)                        |
| Claude in Chrome, where the user is usually signed in already     | `/chrome` in Claude Code                                                                               |

Describe the options in those plain words, without narrating the skill's steps. Once the user picks one, show its exact command and wait until they say it's done.

Never print the secrets file. The sessions saved in `~/.local/state/wp-calypso-verify/` are live logins: never print, copy or commit them, and never save network recordings (HAR files, traces) of a login.

## Calypso Live

1. Take the PR bot's preview link for each affected client, set the path you want to check, and keep the image and environment query parameters.
2. Pass the full URL to `browse.cjs` in single quotes. If no build loads, follow its message. If a container URL has expired, use a fresh bot link.

   ```bash
   node .agents/skills/verify/scripts/browse.cjs 'PASTE_THE_FULL_PR_PREVIEW_URL_HERE' --no-snapshot
   ```

3. Check the final host and path: a signed-in account can redirect from Classic to Dashboard.
4. Check that the report's `preview commit` is the PR head. If it isn't, wait for the `Docker image (Web app)` check on that commit, reread the bot link and check again. If it still serves another commit, verify locally. Never verify an older build.

The preview may also include `trunk` as of build time.

## Running unattended

If you're a subagent that can't ask the user, report back to the agent that started you instead of acting on your own, unless it says no one can answer. When no one can answer at all (a pipeline or cloud run, or a subagent told so), don't stop to ask:

- If you need a [dev server](#dev-server), start it, even when another checkout's is running.
- If the E2E test accounts aren't set up and `E2E_SECRETS_KEY` is set, or you're in a git worktree, run `.agents/skills/verify/scripts/setup-test-accounts.sh`.
- If Chromium is missing, run `(cd test/e2e && npx playwright install --with-deps chromium)`.
- If a check needs a state no test account is in, or would change something, [stub it](#stubbing-responses): stub the write too, and report the backend as unverified.
- If nothing can reach WordPress.com, which `browse.cjs` checks first, check the Dashboard [offline](#offline).
- If you still can't log in, or a check can't be stubbed, skip it and report it as not done, with the reason.

## Browsing

```bash
node .agents/skills/verify/scripts/browse.cjs <url> [options]
```

- **`<url>`** is a path on the local Dashboard (such as `/sites`) or an absolute URL: use one for Calypso Live, production, or Classic on the local dev server (such as `http://calypso.localhost/read`; leave the port out and the script adds it).
- **`{site}`** becomes the test account's site, e.g. `/sites/{site}`. Open it directly, since the first site in the Sites list may be another one.
- **Run the script from the checkout you're verifying**: it uses that checkout's port. It reads `PORT` from the environment or `.env` itself, so don't open `.env`. It accepts whatever server answers, so if you set `PORT` by hand, make sure it's this checkout's server.
- **Don't pipe the output** (e.g. through `tail`): you'd lose the exit code.

| Option                                 | Purpose                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--as <accounts>`                      | E2E account names separated by commas, or `me`. Default `defaultUser`, or `automatticForAgenciesUser` on A4A URLs.                                        |
| `--wait-for <selector>`                | Wait for a Playwright selector, e.g. `'text=Latest activity'`.                                                                                            |
| `--eval <code>` / `--eval-file <path>` | Async Playwright code with `page`, `context`, `screenshot( path, { selector, fullPage, arrow } )` and `loaded()` in scope; its `return` value is printed. |
| `--screenshot <path>`                  | Save a screenshot outside the repo; add `--full-page` for the whole page.                                                                                 |
| `--clip <selector>`                    | Crop the screenshot to the first element matching the selector.                                                                                           |
| `--arrow <selector>`                   | Point a red arrow at the first element matching the selector in the screenshot.                                                                           |
| `--no-snapshot`                        | Skip the ARIA snapshot of `<main>`, printed by default.                                                                                                   |
| `--viewport <WxH>`                     | Default `1440x1000`; e.g. `390x844` for mobile.                                                                                                           |
| `--settle <ms>`                        | Extra wait before reporting. Default `2000`.                                                                                                              |
| `--log-requests <regex>`               | List matching responses with their status and envelope code. Match an API path, e.g. `/rest/v1\.\d/me/`: a bare word also matches script files.           |
| `--stub <code>` / `--stub-file <path>` | Change responses before the page loads; see [Stubbing responses](#stubbing-responses).                                                                    |
| `--offline`                            | Sign in as a made-up account and answer the API from fixtures, with no network; see [Offline](#offline).                                                  |

With several accounts, the script reports on each in turn and adds `-<account>` to screenshot names.

The report lists **problems**: console and page errors, failed requests, and API errors inside `http_envelope` and `_envelope` responses. Before blaming your change, compare with `trunk`, or, for a check with no code change, with a plain load of the same page: a problem that shows there too comes from the environment, e.g. the test account's data. In `requests`, `(stubbed)` marks a response that a stub gave.

The script waits up to 60s for spinners and placeholders in `<main>` to go away. If the report says **STILL LOADING**, the snapshot and screenshot are incomplete; use `--wait-for` or a higher `--settle`.

Each run starts a fresh browser, so chain interactions in one `--eval`. If it throws, the script still prints the report, then the error, and exits with 1. After a click that navigates, `await loaded()` before reading the page, or you may read loading placeholders:

```bash
node .agents/skills/verify/scripts/browse.cjs '/sites/{site}' --screenshot /tmp/settings.png --eval '
  await page.getByRole( "navigation" ).getByRole( "link", { name: "Settings" } ).click();
  await page.waitForURL( /\/settings$/ );
  await loaded();
  return page.getByRole( "heading", { level: 1 } ).first().innerText();
'
```

## Gotchas

- **Calypso routes that need a login redirect when loaded directly**, in any browser: `calypso.localhost:<port>/tags` lands on `/discover/tags` as if logged out, so a working fix looks broken. Load `/read` (or `/home`), then navigate inside the app:

  ```js
  await page.evaluate( () => {
  	window.history.pushState( {}, '', '/tags' );
  	window.dispatchEvent( new PopStateEvent( 'popstate' ) );
  } );
  ```

- **The local Dashboard (`my.localhost`) keeps returning to the wordpress.com “Continue as …” login screen after you sign in** when the browser blocks third-party cookies for the local origin, as incognito windows and automated Chrome profiles do by default. Allow them for the origin, e.g. `http://my.localhost:3000`, or for `https://public-api.wordpress.com` (see `docs/install.md`).
- **Don't wait for `networkidle`.** The dashboard keeps polling. Wait for a visible element.
- **Scope locators to the region you mean.** The site sidebar repeats names used in the page, e.g. a PHP link under Logs, so an unscoped `getByRole` can match the wrong one or one that is covered. Use `page.locator( "main" )` or `page.getByRole( "navigation" )` first.
- **After saving a Dashboard form, wait for its Save button to disable again before you leave the page.** Until the refetch settles, the form still counts as changed, and leaving opens the unsaved-changes prompt.
- **Tour popovers** can cover parts of a screenshot. Dismiss them in `--eval` if they get in the way.
- **Don't count Dashboard snackbars by page text.** A hidden screen-reader region repeats the message and keeps it after the snackbar closes. Count `.components-snackbar` elements right after the action: most snackbars close after 6 seconds. For a screenshot without one, wait until it closes.
- **Sandboxes.** Headless Chromium can reach production even when `/etc/hosts` points at a sandbox. Responses from the edge have an `x-ac` header; sandbox responses don't. To reach the sandbox, start the `--eval` with:

  ```js
  await context.route( /public-api\.wordpress\.com/, async ( route ) =>
  	route.fulfill( { response: await route.fetch() } )
  );
  await page.goto( page.url() );
  ```

## Other browsers

When you drive a browser yourself (Claude in Chrome, Playwright MCP, an automated Chrome profile), sign in by hand:

- Sign in on `wordpress.com/log-in`, then open `calypso.localhost:<port>/read?flags=oauth` once, with the port the dev server printed when it started (3000 in the main checkout). Signing in on the calypso.localhost form doesn't stick: the cookie is refused as cross-site.
- An automated Chrome profile or an incognito window blocks third-party cookies by default; allow them, or the login loops (see [Gotchas](#gotchas)).
- Playwright MCP's browser starts logged out, so it doesn't help when `browse.cjs` can't log in.

On Calypso Live, make the checks in [Calypso Live](#calypso-live) by hand. Read the preview commit from `window.COMMIT_SHA` while the tab is still on the preview host. If the container answers `502` or `504 Gateway Time-out` while it starts, reload after a few seconds.
