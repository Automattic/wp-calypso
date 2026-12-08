The Dashboard fetches data with TanStack Query through `@automattic/api-queries` (query and mutation
factories) and `@automattic/api-core` (fetchers). Rules: `packages/api-queries/README.md`,
`packages/api-queries/AGENTS.md`, `client/dashboard/docs/data-library.md`.

Check in the changed code:

- Data that blocks a route is prefetched in the route `loader` with `ensureQueryData` and read with
  `useSuspenseQuery`. A suspense query with no loader prefetch causes a waterfall.
- A loader that awaits optional data must `.catch()` it, or one failed request errors the whole page.
- `ensureQueryData` ignores `select`, so `select` in a query factory silently doesn't apply in loaders.
- Use-case options (`enabled`, `select`, `staleTime`, `refetchOnWindowFocus`) belong at the call site,
  not in the shared factory.
- With `enabled`, use `isLoading`, not `isPending` (a disabled query stays pending forever).
- Don't override a factory's `onSuccess`/`onError` by spreading; pass callbacks to `mutate()`.
- A list fetched with a page size, then searched client-side, misses items past the first page.
- A response with personal, billing or secret data needs `meta: { persist: false }`.
- Endpoint response shape: read the fetcher's type and the endpoint before assuming `{ success: true }`.
- Reuse an existing query instead of adding a second one for the same endpoint.

Wrong data, a crashing route or a silent failure is `high`; a misplaced option is `medium`.
