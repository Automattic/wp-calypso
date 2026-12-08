The Reader (`client/reader`) is moving from Redux to React Query. Read `client/reader/AGENTS.md`, and
`client/reader/social/AGENTS.md` for the multi-protocol social surfaces, before flagging a convention.

- New data fetching uses React Query through `@automattic/api-queries`. Don't add Redux data-layer
  handlers (`dispatchRequest`), `QueryReader*` components, `connect()`, or reintroduce
  `state.reader.follows` or `SyncReaderFollows`.
- Mutation factories used from the Reader take the consumer's `QueryClient`; they must not use the
  singleton `queryClient`.
- Before a cache key is removed or renamed, every reader of that key is updated.
- Optimistic updates also invalidate in `onSettled`, and `cancelQueries` is scoped to the affected key.
- Feed and social content is untrusted HTML. It goes through the DOMPurify setup in
  `client/reader/social/components/post-card/sanitize-post-html.ts`; never set `ALLOW_UNKNOWN_PROTOCOLS`.
  IDs placed in a URL path go through `encodeURIComponent`.
- A `switch` over an error or protocol union ends with a `default:` arm that uses `satisfies never`.
- Don't wrap a whole card in `<a>`.
