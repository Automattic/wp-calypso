# Testing

Prefer fewer tests. Add one only if breaking the behavior would stop someone from finishing a task, or cost them data, money or access. Before you add one, check whether an existing test already covers it or could with a small change. Follow these rules even when nearby tests don't.

## Test Types

| Type          | Entry point                                   | Lives in                                       | Tests only                                                                          |
| ------------- | --------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| **E2E**       | Real browser, real backend                    | `test/e2e/specs/dashboard/`                    | Critical flows across pages                                                         |
| **Route**     | `renderRoute( url )` with the real route tree | `test/route.test.ts` next to `route.ts`        | The wiring: the URL resolves, guards redirect, search params are kept or normalized |
| **Component** | `render( <X { ...props } /> )`                | `test/<file>.test.tsx` next to the component   | What the component does: screens, cards, modals, forms, all the same                |
| **Function**  | Call it, or `renderHook()`                    | `test/<file>.test.ts` next to the util or hook | Logic in a file under a `utils/` or `hooks/` folder                                 |

## Every Test

Do:

- Prove the test can fail: break the line of code it covers.
- Name the top-level `describe()` after what the file tests: `<SiteSettingsPhpScreen>`, `usePersistentVisitCounter`, `/sites/$siteSlug/settings`.
- Name a test after what the user sees: `shows …`, `redirects to …`.
- Keep fixtures to the fields the assertions need. Remove a field and run the file to check.

Don't:

- Add a test just because the PR fixes a bug. The same bar applies.
- Add a test to make up for testing steps you couldn't run in a browser. Say you skipped them instead.
- Add a test for copy, styling or a refactor that changes no behavior.
- Repeat what `test/dashboard/vitest-setup.ts` does: importing `jest-dom`, `nock.cleanAll()`, `vi.clearAllMocks()`.
- Add comments that narrate the test.

## Route

Example: [`sites/site/test/route.test.ts`](../app-dotcom/routes/sites/site/test/route.test.ts)

Do:

- Write one test per route, `renders`, that asserts the screen's heading.
- Add one test per guard or access check.
- Group tests that need the same state: `while the site turns Atomic`.
- Import the lazy screen, its layout, its error component and its redirect targets at the top of the file, in that order: the screen, its own layout and error component, its parents' layouts from the nearest, then the rest.
- Import fixtures and mock helpers from `test-utils/render-route.tsx` only, `defaultUser` and `queryClient` included: importing `test-utils` first loads the config before `render-route` mocks it.
- Build URLs and request paths from the fixtures: `` `/domains/${ testDomain.domain }/dns` ``. A variant is a spread: `{ ...testSite, is_wpcom_atomic: true }`.
- Set up in this order: feature flags, the helpers from the outermost route's data in, then `nock()` for the screen's own requests.
- Mock a request with its helper when there is one. Write `nock()` for an error reply or a reply the helper can't give.

Don't:

- Mock what `renderRoute()` already mocks for the routes above the pages.
- Assert screen content beyond the heading.
- Call `beforeLoad`, `loader` or `validateSearch` directly.
- Test what a screen does with a search param. That's a component test.

## Component

Examples: [a list](../app-dotcom/routes/sites/test/index.test.tsx), [a form](../app-dotcom/routes/sites/site/settings/php/test/index.test.tsx), [a card](../sites/scan/components/scan-card/test/index.test.tsx), [a card with a request and a snackbar](../domains/domain-list/components/domain-upsell-card/test/index.test.tsx)

Do:

- Group a screen's tests by section: `header`, `notices`, `cards`.
- In a screen test, check which child components show. Test what a child shows in that child's test.

Don't:

- Find elements by test ID, class, `selector` or `.parentElement`: give the component an accessible name.
- Add a test to check that something doesn't show. Test the case where it shows.

## Function

Examples: [a hook](../app/survicate/test/use-visit-counter.test.tsx), [a utility](../utils/test/date-range-search.test.ts)

Don't:

- Test a helper inside a component's folder on its own: test it through the component.
- Test a one-line util on its own: `isP2()` is covered by `button is disabled for P2s`.

## Mocking

Do:

- Turn a feature flag on or off with `config.enable()` or `config.disable()`, and reset it in `afterEach`.
- Assign an experiment by writing the assignment to `localStorage`, as [`account-recovery-interstitial`](../app/account-recovery-interstitial/test/index.test.tsx) does.
- Assert a snackbar with `select( noticesStore ).getNotices()`.
- Put a mock in `beforeEach` only when every test needs it. When one test needs a different site, each test mocks its own: nock answers with the first mock that matches.
- Add a helper to `test-utils/render-route.tsx` for a request the routes above a page make, or one that route tests in different areas mock with the same reply. A request only one area makes stays a `nock()` in its tests.

Don't:

- Mock dashboard components or hooks, including `app/locale` (the test user is already `en`) and `app/shopping-cart` (mock its requests).
- Mock `@wordpress/data` to check snackbars, as some older tests do.
- Leave unused mocks: nothing warns you about them. To check one, remove it and run the file.
- Use `nock.delay()` to test a loading state: on a slow run, the reply can arrive before the check. Make the reply wait for a promise, and resolve it after the check.
- Write data into the query cache by hand with `setQueryData`, even to make a test faster: mock the request. Seed the cache only as a last resort, when the test checks a cache state that a mocked request can't produce, such as data that's out of date.

## Traps

- **Creating your own `QueryClient`:** set `staleTime: Infinity`. Otherwise, on a slow run, the component can request the same data twice, and the second request has no mock.
- **Rendering a component that reads data with `useSuspenseQuery`, itself or in a child:** to test what shows after the data loads, use `await renderLoaded()`, as the [Domains test](../app-dotcom/routes/domains/test/index.test.tsx) does. With `render()`, the component suspends, and React holds back what replaces a loading fallback for 300 ms, so every test waits that long. Use `render()` for anything else, such as a loading state or a change to the URL.
- **Checking the URL after `router.history.push()`:** use `router.history.location.search`. `window.location` updates a moment later, so you could be checking the old URL.
