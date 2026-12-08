Test rules: `client/AGENTS.md` (Testing), `client/dashboard/docs/testing.md` for Dashboard tests, and
`test/e2e/AGENTS.md` for E2E specs. ESLint enforces the rules the testing doc lists under "What Lint
Enforces"; don't repeat them.

This repo wants fewer, better tests. A test earns its place when it proves behaviour a user can see or a
caller relies on, and would catch a realistic regression.

Flag in the tests this PR adds or changes:

- Tests of the implementation: asserting on internal helpers, call order, mocks being called, query keys,
  config shapes or CSS classes, instead of what renders or what a caller gets back.
- Querying by test ID or CSS class instead of role, label or text.
- Mocking the Dashboard's own components or hooks, `@tanstack/react-query`, `@automattic/api-queries`,
  `@automattic/api-core` or the router, instead of seeding the `QueryClient` and using `nock`.
- `nock.delay()`, real timers or sleeps that make a test timing-dependent.
- `@testing-library/react`'s `render` instead of the Dashboard's (`test-utils.tsx`). `renderRoute` and a real
  route tree are fine.
- `fireEvent` where `userEvent` works.
- Near-duplicate tests one table-driven test would cover, and tests that catch no realistic regression.

`toBeVisible()` is preferred over `toBeInTheDocument()`, but jsdom can't compute visibility in some cases;
don't flag `toBeInTheDocument()` where `toBeVisible()` would not work.

A `test/routes.test.ts` that checks a moved page's heading through the route tree is expected, not redundant.

Don't ask for new tests on code that isn't critical. Findings here are `medium` at most.
