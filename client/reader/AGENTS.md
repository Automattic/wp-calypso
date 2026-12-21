# Reader

The Reader is the WordPress.com feed reader: following sites, discovering content, managing subscriptions, likes and conversations.

Most routes are listed in [README.md](./README.md). The social ones live under `connections/`, `atmosphere/`, `mastodon/` and `fediverse/`; `client/sections.js` has the full list.

## Linear issues

File Reader issues under the **Reader** team (key `READ`), not `LIN`; with the Linear MCP tools pass `team: "Reader"`. A bug gets `labels: ["Bug"]` and a `priority` (1=Urgent … 4=Low). Link a PR to its issue with `Closes READ-123` (the ID, not the URL) so the issue closes on merge.

## Dark mode

- Shared dark-mode tokens and overrides for components used across Calypso live in `client/lib/color-scheme/dark-theme.scss`. Add or reuse values there when the style belongs to a shared component or affects several areas.
- A component not yet used on a dark-mode surface gets checked in dark mode. One already covered by the shared baseline needs a check only if the new use adds variants, states, wrappers or local CSS.
- Keep Reader-only dark-mode exceptions in the Reader stylesheet that owns the surface, and override existing CSS custom properties rather than hardcoding colors.
- Inside a CSS Module (`*.module.scss`), `:root` overrides can't reach the hashed class; use the `when-dark-theme` mixin from `calypso/assets/stylesheets/shared/mixins/dark-theme`.

## Data fetching

New Reader data goes through React Query (`@automattic/api-core` for endpoints, `@automattic/api-queries` for queries and mutations), never new Redux data-layer handlers. The recipe is in [`client/reader/data/README.md`](./data/README.md).

Reach for the idiomatic TanStack Query answer before hand-rolling effects, refetch chains or cache writes:

- Pagination: `useInfiniteQuery`, with the stop condition taken from the API's real contract (page caps, server filtering, `total`), not an assumed page size. Stopping on a short page once hid every page after the first in the org sidebar.
- Refetching: `staleTime`/`gcTime`, `invalidateQueries` or `refetch`, not `useEffect` loops.
- Loading, error and empty UI: the query's own `isPending`/`isError`/`data`.
- Comment any deliberate departure from the idiomatic pattern.

A read hook that wraps `useQuery` takes an optional second argument for query config (`enabled`, `refetchOnMount`), typed as a plain object, rather than a `null` id to disable it. Spread it into the query, then AND the caller's `enabled` with any condition the hook needs. A `Pick< UseQueryOptions >` type breaks the `useQuery` overload; `useIsPostSaved()` in `client/reader/data/saved-posts/use-saved-post-keys.ts` has the shape.

For post reads, use `usePost()`, and `useCachedPost()`/`useCachedPosts()` only for a deliberate cache-only read such as a stream list. A new query that produces Reader posts goes through `usePostQuery()`/`usePostsQuery()`, so normalization and the canonical post cache stay in one place. [`client/reader/data/post/README.md`](./data/post/README.md) explains both.

### Mutation factories must accept the consumer's `QueryClient`

Calypso boots its own `QueryClient` (`client/state/query-client.ts`, injected in `client/controller/index.web.jsx`); the Dashboard uses the singleton from `@automattic/api-queries`. A mutation factory that touches the cache must take the consumer's `QueryClient` as an argument. If it uses the singleton, its invalidations land on the Dashboard's client and the Reader never refetches.

### Optimistic mutations

For a new optimistic mutation that patches React Query caches:

- Scope the patcher to the right key namespace. Mastodon status IDs are local to a connection's home instance, so filter by `connectionId` (and pass `cancelQueries` a `predicate`), or one account's patch lands on another's posts.
- Await `cancelQueries` without a `try`/`catch`. In this repo's TanStack Query (5.83) it ends in `.catch( noop )` and can't reject, so older code that wraps it is dead code, not a model.
- Add a `default:` arm to error-message switches. Exhaustiveness checks keep them complete today, but a widened error type would otherwise return `undefined` and show an empty notice.
- `encodeURIComponent` any wire ID put in a URL path, even when today's validator says it's URL-safe.
- Keep connection-scoped state explicit: pass the connection down panel, provider, button. Don't read "the current connection" from Redux.

## SSR

A route that needs SSR has `.node` and `.web` variants plus a `package.json` shim mapping `main` to the node file and `browser` to the web file (see `discover/index.node.jsx`).

## URLs

Build Reader URLs with the helpers in `client/reader/route/index.js` (`getPostUrl`, `getFeedUrl`, `getSiteUrl`, `getTagStreamUrl`), never by hand.

## Shared code

Changes to these reach other surfaces, so check their other users: `client/state/reader/`, `client/blocks/reader-post-card/`, `client/blocks/reader-full-post/`, `client/components/post-excerpt/`.

## New code

Much of the Reader still uses patterns new code should not copy, so don't take a neighboring file as the model:

- Use `useSelector`/`useDispatch`, not the `connect` HOC.
- Translate with `useTranslate()` from `i18n-calypso`, not the `localize` HOC. The Reader keeps `i18n-calypso` over the `@wordpress/i18n` default in `client/AGENTS.md`, since nearly all Reader strings already use it.
- Name Tracks events `calypso_reader_*` and send them with the `recordReaderTracksEvent` action, not the deprecated `recordTrack()` from `client/reader/stats`.
- Use `@wordpress/components`, not `@automattic/components`.
- Write new components as TypeScript function components with named exports and tests. Don't export their prop types; consumers use `React.ComponentProps< typeof Component >`.

## Tests

- Render Redux-dependent components with `renderWithProvider` from `calypso/test-helpers/testing-library`.
- Mock HTTP with `nock` and test the real component, rather than mocking components.
- Find elements with ARIA queries (`getByRole`, `getByLabelText`), not CSS selectors or test IDs, and drive input through `const user = userEvent.setup()`.
