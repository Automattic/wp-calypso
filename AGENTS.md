# Calypso

Monorepo for WordPress.com's web clients (`client/`), shared packages (`packages/`) and standalone apps (`apps/`).

## Confidentiality

This is a public repository. Never put an internal link or hostname in a PR description, review comment, commit message, code comment, or any other public-facing text: no URLs of P2s or other internal wordpress.com sites, no Slack, Linear, HackerOne, private GitHub repository, or GitHub Enterprise URLs, and no other internal tool URLs. Public product URLs such as `https://wordpress.com/sites` are fine.

Use shortlinks instead:

- P2 post: `PCYsg-hS-p2`
- Slack message: `p<message>-slack-<channel>`, or `p<message>/<thread>-slack-<channel>` for a reply in a thread
- GitHub Enterprise issue or PR: `<number>-ghe-<org>/<repo>`
- Linear issue: the bare issue key, `LIN-123`

## Conventions

- Don't write comments that narrate the code or explain the change: that belongs in the PR description. Comment only what a future reader needs, such as non-obvious rationale or gotchas, in a line or two, and match the surrounding density.
- Fix type errors at the source. Use `@ts-expect-error`, `@ts-ignore` or `as any` only when you can't, and say why in a short comment next to it.
- Don't use `@automattic/calypso-products` in new code. Prefer backend-driven data (e.g. `@automattic/api-queries`).

## Development

- `yarn start` runs the full dev server.
- `yarn start-dashboard` runs a lighter build with the Dashboard, Stepper, signup and checkout, without the login page.
- The dev server uses `PORT` from the environment or the repo-root `.env`. Otherwise it uses `3000` in the main checkout, or a port derived from the path in a linked worktree, which it prints on start. Don't create or modify `.env` unless asked.
- If `yarn start` runs out of memory, use `NODE_OPTIONS=--max-old-space-size=8192 yarn start`. For other environment errors, run `yarn calypso-doctor`.
- Always include the `@automattic/` scope in npm registry commands (`npm view`, `npx`, `yarn add`): unscoped names of our packages can be squatted with malware. For a `"private": true` package, read its `package.json` instead.

## Testing

- Run only the tests your change affects, using the script for that folder:
  - `client/dashboard`: `yarn test-dashboard <path>`
  - `client/server`: `yarn test-server <path>`
  - Rest of `client`: `yarn test-client <path>`
  - `packages`: `yarn test-packages <path>`
  - `apps`: `yarn test-apps <path>` (not included in `yarn test`)
- Add a new test only if the area's `AGENTS.md` or testing docs call for one.
- Type-check the code you touched. With less than 8 GB of memory, follow the low-memory steps in the [`verify` skill](.agents/skills/verify/SKILL.md) first:
  - `client`: `yarn typecheck-client`
  - `packages`: `yarn typecheck` (also rebuilds the package types that `client` reads)
  - `apps`: `yarn tsc --noEmit --composite false --declaration --project apps/<name>/tsconfig.json`
- Lint and format only the files you changed: `yarn eslint <files>`, `yarn stylelint <files>`, `yarn prettier --write <files>`.
- E2E tests: see `test/e2e/AGENTS.md`.

## Verification

Before calling a change done, verify it with [.agents/skills/verify/SKILL.md](.agents/skills/verify/SKILL.md). Read it before opening Calypso in any browser too: it covers which account to use, what you may change with it, and how to sign in.

## Pull requests

- To commit, push a branch or open a pull request, follow [.agents/skills/create-pr/SKILL.md](.agents/skills/create-pr/SKILL.md).
- If CI fails on a test unrelated to your change, don't edit the test. Check whether it also fails without your change, then report it as flaky or as coming from `trunk`.
- Only merge when the user asks. First, update the branch if it's days behind `trunk`, since CI tests the branch without merging `trunk`. Then re-run `check-channel-status`, since its green can be hours old.
- Add the `Ignore Red Slack` label only when the user asks.
