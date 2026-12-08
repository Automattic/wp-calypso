# static-site-import-preview flow

Moves a site built on another platform (Wix, Squarespace, and similar) to WordPress.com: identify
the source, copy it onto a free preview while the customer watches, then pick a plan and check out
for that preview.

```mermaid
flowchart TB
  A1["Signup or login"] --> A2["Identify source"] --> A3["Progress step (copies onto preview)"] --> A4["Plans"]
  A4 -- "Pick a plan" --> A5["Checkout for the preview"] --> A6["Preview's Overview"]
  A4 -- "Skip" --> A7["Preview's homepage (share link)"]
```

The identified source is kept in the flow’s state (`useFlowState`, under the identify step’s slug)
for this session, not in the URL. Opening the flow with `?from=<source>` (and optionally
`&platform=`) skips identification and stores that source in the flow state the same way.

The plans grid is the default one, without Free, since the move needs a paid plan, with **Skip**.

## Steps

| Step                          | Screen                                                       |
| ----------------------------- | ------------------------------------------------------------ |
| `user`                        | Signup or login, skipped for a logged-in user                |
| `site-migration-identify`     | The source's address, analyzed as in `site-migration`        |
| `static-site-import-progress` | Starts the move onto a preview site, and shows it to the end |
| `plans`                       | Plan selection for the preview, with Skip to its homepage    |
| Checkout                      | Payment for the preview, then its Overview                   |

The progress step starts a static site import session, then builds a preview site through the
`preview` WoW funnel (`/sites/new` with `wow_funnel=preview` and the session’s
`import_session_id`). WordPress.com delivers the import onto the preview as soon as the build
lands. The started session and preview are kept in the flow state under the step’s slug, with the
source they copy. Going back to the step for the same source picks up that move (`startedImport`)
instead of starting another.

The step tracks the move with the same parts as the site’s Overview: the hook
(`useStaticSiteImport`) from `@automattic/api-queries`, and the site window
(`StaticSiteImportPreviewWindow`) and the stages (`StaticSiteImportStageProgress`) from
`@automattic/components/src/static-site-import-progress`. The stages are a bar with a segment per
stage, each filling as its stage goes, over what each finished stage did. The stages and the window
show as soon as the step opens, before the session exists. The window shows two colliding cards
until the first page is copied, then the list of pages, with a check on each copied one. When the move finishes, or the customer selects **Continue while
we’re copying**, the flow offers plans, and checkout buys the plan for the preview, which then
opens its Overview. Skipping plans before the move finishes goes back to the progress step, which
then offers only **Go to dashboard**: the preview’s Overview, which shows the move. Once the move
finishes, even while the customer was on plans, the flow opens the preview’s homepage from there,
as skipping plans then would. Skipping plans
after the move finished opens the preview’s homepage through its share link, or its Overview
without one.

## Failures

- Identification finds WordPress: the customer continues to `site-migration`'s check step.
- Identification finds a source the static import can’t take (parked, unhealthy, or skipped):
  the customer continues to `site-migration`'s identify step, which offers its usual paths.
- The session API finds WordPress behind the source: as above, `site-migration`'s check step.
- The session API refuses the source: the progress step says so and offers help.
- The server won’t build a preview: the customer goes to `static-site-import`'s plans step to
  buy a site for the move instead.
- The move fails, stalls, is refused or can’t be read: the flow opens the preview’s Overview,
  which explains what happened and offers what can be done about it.
- Anything else: the error step.

## Feature flag

`migration/non-wordpress-source`, like `static-site-import`. With it off, the flow isn’t
registered.

## Testing instructions

1. Run `yarn start` and open `/setup/static-site-import-preview` while signed out. Sign up or log
   in with an account allowed to create preview sites.
2. Enter a Wix or Squarespace URL. Confirm analysis finishes, and the flow stays in signup on
   **Copying your site**.
3. Go back in the browser. Confirm the flow returns to **Copying your site** for the same move,
   and no other preview site is created.
4. Confirm each segment of the bar fills as its stage goes, and each finished stage says what it
   did. Confirm the window shows two colliding cards until the first page is copied, then lists
   the pages. Wait for the move to finish. Confirm the flow opens
   `/setup/static-site-import-preview/plans`, without Free.
5. Pick a plan. Confirm checkout is for the preview site, and completing it opens the preview’s
   Overview.
6. Repeat, selecting **Skip** on plans. Confirm it opens the preview’s homepage through its share
   link, past Coming Soon.
7. Repeat, selecting **Continue while we’re copying** during the move. Confirm it opens plans, and
   **Skip** there returns to **Copying your site**, now with only **Go to dashboard**. Confirm that
   button opens the preview’s Overview with the move under way, and that waiting for the move to
   finish instead opens the preview’s homepage through its share link. Repeat, staying on plans
   until the move finishes before selecting **Skip**. Confirm it opens the preview’s homepage.
8. Open `/setup/static-site-import-preview?from=<a Squarespace URL>` while logged in. Confirm it
   skips the address step and shows the move’s progress the same way.
9. Enter a WordPress site’s URL. Confirm the flow continues to `/setup/site-migration`.

## Owned by

@Automattic/dotcom-stepper
