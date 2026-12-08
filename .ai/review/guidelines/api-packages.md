`packages/api-core` holds fetchers and mutators; `packages/api-queries` holds the TanStack Query factories
built on them. Read `packages/api-core/README.md`, `packages/api-queries/README.md` and
`packages/api-queries/AGENTS.md` before flagging a convention.

- Reads go in `fetchers.ts` as `fetch*`, writes in `mutators.ts`. Fetchers return the rawest response;
  shaping happens at the call site.
- Factories use `queryOptions()` and `mutationOptions()`. No `select`, `enabled`, `staleTime` or other
  use-case options in a factory.
- Every mutation sets `meta.statId`, named `<noun>-<verb>`, at most 28 characters. Match the naming of the
  sibling mutations in the same family before suggesting a rename.
- A factory's `onSuccess` only invalidates or updates cache. Navigation, snackbars and other side effects
  belong at the call site, never in `queryFn`.
- Queries persist to `localStorage` by default. A response with personal, billing or secret data needs
  `meta: { persist: false }`.
- Fetchers import `wpcom` from the package's own `wpcom-fetcher`, not from `calypso/lib/wp`.
- These packages are used by the Dashboard, Calypso and the Reader. When a fetcher's return type, a query
  key or a factory's options change, grep every consumer and report the ones the change breaks.
- Reuse an existing fetcher or query for the same endpoint instead of adding another.
