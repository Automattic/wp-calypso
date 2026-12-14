# "Discover new blogs" — Reader Recent-feed module (READ-542)

A bounded, feature-flagged module in the Reader's **Recent** feed (`/read`)
that surfaces the per-user snapshot of out-of-network post recommendations
exported by READ-541.

## Status

Wired to `GET /wpcom/v2/reader/new-blogs` (wpcom: `rest-api-plugins/endpoints/reader-new-blogs.php`
over `lib/reader-oon-recs`), which reads the caller's row from `reader_oon_recs`,
applies the serve-time public/deleted guard and caps the list. The client side
is `@automattic/api-core` `fetchReadNewBlogs` + `@automattic/api-queries`
`readNewBlogsQuery`. Hide is persisted to account preferences
(`reader-discover-new-blogs-hidden`), and per-card X dismisses persist via the
recommended-sites dismiss endpoint (with localStorage caches on this browser).

## Feature flag

`reader/discover-new-blogs`

On (`true`) in every environment, so every eligible user sees the module.
`?flags=-reader/discover-new-blogs` switches it off from the URL, and switching
the flag off is the kill switch.

Mount point: `client/reader/following/main.tsx` calls `useNewBlogs( { isActive } )` and, when
the flag is on, the view is the "all subscriptions" Recent stream (no `feedId`),
the user has recs (none while loading or for cold-start) and has not hidden the
module, passes `<DiscoverNewBlogs />` to `<ReaderStream>` as `inStreamBlock` at
`inStreamBlockPosition` 2, i.e. the third spot after two recent posts.

## A/B (READ-543)

The module was tested as ExPlat experiment `calypso_reader_discover_new_blogs_202610_v1`
before it shipped to everyone with recs (READ-888).

Placement note: the PRD said "never in the chronological follow feed", but the
READ-542 thread (rob.pugh, Dave Martin, 2026-09-03) moved it to Recent so the
A/B isn't measuring one recommendation design against another on Discover.

## Behaviour (from the READ-542 answers + project design)

- Heading "Discover new blogs" with a **Hide** link that hides the module
  (persisted to account preferences under `reader-discover-new-blogs-hidden`,
  with a user-scoped `localStorage` fallback while a save is in flight and
  read-only fallback for the legacy `reader-new-blogs-hidden-v1` key).
- Fixed **3** cards, no selector. **More like this** pages to the next 3 recs and
  disappears when the snapshot is exhausted. Each card: site icon + name, **Subscribe**
  (`ReaderFollowButton`, follow source `reader-discover-new-blogs`), an **X**,
  post title (opens the Reader full-post view) and a two-line excerpt.
- Return visits advance past cards the reader already saw or opened (persisted per
  user under `reader-new-blogs-history-v1:<userId>`) and exclude blogs the reader
  already follows. The seen/opened snapshot stays stable across SPA back navigation
  within the same visit (30 minutes of inactivity on Recent) so opening a post or toggling
  Subscribe does not swap out sibling cards until a page reload or later visit. Once
  every eligible card has been seen, return visits rotate least-recently-seen
  unopened cards first; if every card in the snapshot has been opened, dismissed, or
  followed, the module hides until a data refresh brings new posts.
- The X means "not interested": the card disappears immediately, every rec from
  that blog is filtered out (persisted under `reader-new-blogs-dismissed-v1`),
  and the Reader's existing recommended-site dismiss
  mutation is called so the blog stays out of recommendations, the same thing
  the sidebar's Recommended sites card does.

## Testing states

The module reads the real endpoint, so states follow your user's row in
`reader_oon_recs` (no row or empty `recs` = cold-start, nothing renders).
Dismissed blogs cache locally under `reader-new-blogs-dismissed-v1` (in addition
to the server-side dismiss store). The hidden flag is stored in the account
preference `reader-discover-new-blogs-hidden`; to reset and un-hide, delete
`reader-discover-new-blogs-hidden` from the account's preferences and clear any
`reader-new-blogs-hidden-v1` / `reader-new-blogs-hidden-v1:<userId>` keys in
`localStorage`. Clear `reader-new-blogs-history-v1:<userId>` to reset seen and
opened rotation state.

## Data shape

`ReadNewBlogsRec` = `{ blogId, postId, score }` — the endpoint's `{ blog_id, post_id, score }`
mapped to camelCase by api-core (from the warehouse table: `source_id`→`blogId`,
`item_id`→`postId`, `recommendation_score`→`score`, `rec_rank`→array order).

Each `(blogId, postId)` is hydrated through the Reader post store (`usePost`)
and rendered by the module's own card (`card.tsx`). An error post (deleted /
private / 404) renders nothing, which doubles as the client half of the
serve-time guard.

## TrainTracks (READ-543)

The endpoint doesn't send railcars, so `useNewBlogs` mints one per rec per snapshot
(`buildRailcar`: `{ railcar, fetch_algo: 'cluster_rec_v0', fetch_position, rec_blog_id,
rec_post_id }`, `fetch_position` = 1-based snapshot rank) and every event for a card shares it.
The module renders `NewBlogRec` = `ReadNewBlogsRec` + `railcar`.

| event                          | when                                | `action`                                                               |
| ------------------------------ | ----------------------------------- | ---------------------------------------------------------------------- |
| `calypso_traintracks_render`   | card on screen, once per card       | — (`ui_algo` `reader_recent_discover_new_blogs`, `ui_position` = slot) |
| `calypso_traintracks_interact` | title click                         | `recommended_post_clicked`                                             |
|                                | Subscribe / Unsubscribe             | `recommended_site_subscribed` / `recommended_site_unsubscribed`        |
|                                | X                                   | `recommended_site_dismissed`                                           |
|                                | More like this (per card on screen) | `recommended_more_clicked`                                             |
|                                | Hide (per card on screen)           | `recommended_module_hidden`                                            |

The `calypso_reader_discover_new_blogs_*` Tracks events from READ-542 fire alongside.
`_render` fires on the first card impression (not on mount), so it counts the same
thing as the TrainTracks renders. Helpers live in `tracks.ts`.

## Wiring left to do

1. Record per-card dismisses against the recs snapshot once the dismiss store exists (READ-542 layer 3).
