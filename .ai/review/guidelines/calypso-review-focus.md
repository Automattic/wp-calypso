wp-calypso holds several apps with their own rules. Before reviewing a changed file, read the nearest
`AGENTS.md` above it (for example `client/dashboard/sites/AGENTS.md`, `packages/agents-manager/AGENTS.md`)
and the root and `client/` ones, and apply what they say to the lines this PR changes.

What reviewers here look for first:

- Behaviour a user would hit: a wrong response shape assumed from an endpoint, a modal closed mid-action,
  history entries pushed twice, a request that fires before its guard, a failure with no message.
- Loading, error and empty states, and silent failures.
- A new component, hook, fetcher or type that copies one that already exists. Grep before you claim it.
- Work that drops behaviour the old screen had (a Tracks event, a notice, a server error message) when a
  screen moves from classic Calypso to the Dashboard.

Don't flag:

- A comment that explains why. Only flag a comment that restates the code or narrates the change.
- An import or pattern the codebase already uses many times. Grep the count before calling it a boundary
  violation; a wrong boundary is a finding only when the import is new to that area.
- Style that ESLint, Stylelint, Prettier or TypeScript already check.
- Missing tests. Ask for one only for logic whose failure would cost money or data (checkout, billing,
  data loss), or when a fix has no test that would catch the bug coming back.
- The same problem twice. Report it once, at its first occurrence, and say where else it appears.
