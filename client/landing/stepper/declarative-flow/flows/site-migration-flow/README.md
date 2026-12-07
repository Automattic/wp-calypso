# Site migration

Shared migration router for source identification, destination selection, and plan selection. WordPress source access and migration execution belong to the Migration Status Dashboard (MSD).

Non-WordPress sources use the existing importer routes, or the static site import steps below when the URL analyzer reports `static_site_importable`. Backup upload is deferred and has no entry point in this flow.

## Entry points

- `/setup/site-migration`: the user enters their site address and runs URL/platform analysis before signup or login. Without a destination in the URL, WordPress sources also reach the site checks and plans signed out, and unified checkout creates the account with the site. Picking an existing destination, and every step after checkout, requires login. Static-site import continues to public plan selection the same way.
- Selecting WordPress from the platform list returns to the address form, prefilling any earlier address. Continue keeps the selected WordPress platform and runs the existing analysis to detect WordPress.com hosting. Other detected platforms or analysis failures do not override the manual selection.
- `/setup/site-migration/site-migration-identify?from=<url>&start=true`: hands over an address the user already submitted elsewhere, such as a landing page. Identify checks it once on arrival; going back to identify shows the address form.
- Landing pages built with landpack's `url-analyzer` block (e.g. `/move`) currently run their own analysis and link WordPress sources to `sitePicker?from=<url>&platform=wordpress&start=true`. `initialize` rewrites those to identify. Point the block at identify and drop its routing and this rewrite.
- Leftover links to the removed `site-migration-instructions` step (the legacy migration key workflow) are rewritten to identify by `initialize`, keeping their query string.

## Handoff

- New destination: choose a plan → unified checkout, which creates the site → checkout return → configure → site migration page.
- Eligible existing destination: confirm replacement → configure → site migration page.
- Existing destination needing an upgrade: choose a plan → configure → checkout → site migration page.

Choosing "I'll do it myself" on how-to-migrate continues to the site checks when the source is WordPress and a destination is known; otherwise it starts over at identify.

Configure saves only `source_url`. It resets migration state, so it runs after an explicit continuation, never merely opening a result or plans page. The checkout return step configures only for the tab that went to checkout (the signup flow name `goToUnifiedCheckout` records, cleared on first use); a reload or later visit goes straight to the site's migration page. MSD owns choosing the source connection and starting the migration; this router does not call the run endpoint. Configure failures use the shared Stepper error screen.

Checkout for an existing destination returns to its migration page in MSD, and cancelling returns to plans with the destination and source context retained. Cancelling unified checkout returns to plans with no site created. Entry attribution, session, and development flags survive the handoff.

## Static site import

A working site on another platform (Wix, Squarespace, and similar) that the URL analyzer reports as `static_site_importable` stays in this flow, behind the `migration/non-wordpress-source` flag. Plans tells it apart from a WordPress migration by `from` and a non-WordPress `platform` on the URL, and shows the grid without Free or Enterprise, with Personal recommended.

- Confirmation: identify sends every source to `site-migration-check`, like a WordPress one. For a platform the analyzer recognized (Wix, Squarespace and similar) and a new site, the step hands the source straight on to plans, replacing itself in history. A picked destination, whose content is replaced, or an `unknown` platform gets the confirmation first; the reading step then doesn't ask again for that source and destination.
- Plans first: identify → check → `plans` → checkout → `static-site-import-reading`, which starts the import session and opens the destination's Overview with `importSessionId`. Unified checkout creates a new destination; site checkout upgrades a free existing one, and a paid one skips plans. Cancelling unified checkout returns to reading with `checkoutExit=1`, which imports onto a free preview site and opens its Overview.
- Preview first: `static-site-import-progress?from=<url>` copies the site onto a preview while the customer watches, then offers plans for that preview, with **Skip** to its homepage through the share link. The started move is kept in the flow state under the step's slug, so going back to the step for the same source doesn't copy it again.
- The session API finding WordPress behind the source continues to `site-migration-check`. A source it refuses, or a failure to start, falls back to the content importers for the destination.

`/setup/static-site-import` and `/setup/static-site-import-preview`, which ran these steps before, redirect here (`utils/flow-redirect-handler.ts`): plans and reading keep their step, preview links with a source open the progress step, and anything else starts at identify.

## Testing instructions

1. Open `/setup/site-migration` while signed out. Verify the address form, the site checks and plans all work signed out, and that unified checkout asks for an account, creates the site, and lands on the site's migration page in MSD (configured once: reloading the checkout return page doesn't configure again).
2. Enter a WordPress source. Verify the loading, unreachable, HTTP, and already-on-WordPress.com states as appropriate.
3. Without a destination, **Continue** opens plans; select a plan to create a site. To use an existing site instead, use **Change** on the destination. It's hidden for an account with no sites.
4. Verify the confirm screen: the source and destination with **Change** links, and the panel showing the source alone (new site) or the source over the destination it replaces. **Replace and continue** configures an eligible destination and opens plans for an ineligible one. **Change** on the source returns to address entry; on the destination it opens the picker, whose **create a new one** returns to the confirm screen for a new site.
5. In a test account, continue and verify one configure request containing only the source URL, followed by checkout or the destination's migration page. Do not use a destination with an active migration: configure resets migration state.
6. Verify configure failure opens the error screen, repeated clicks do not duplicate requests, and opening or refreshing results/plans does not configure.
7. Cancel checkout for an existing Free destination and verify plans retains it; cancelling unified checkout for a new site returns to plans with no site created. Verify Back from the confirm screen after picking a site skips the picker, returning to the confirm screen as it was and then to address entry.
8. Verify non-WordPress sources retain their existing routes, and that a Wix or Squarespace URL continues to `/setup/site-migration/plans` with the static import grid, without a confirmation for a new site and with one when a destination is picked (`?siteId=<id>&siteSlug=<site>`). Open `/setup/static-site-import/plans?from=<a Wix URL>&platform=wix` and `/setup/static-site-import-preview?from=<a Wix URL>` and verify they land on `plans` and `static-site-import-progress` here. Open `/setup/site-migration/site-migration-instructions?siteSlug=<site>&siteId=<id>` and verify it lands on identify with the query string kept.
9. Open `/setup/site-migration/sitePicker?from=<url>&platform=wordpress&start=true&ref=move-lp` (what `/move` sends). Verify a single page load straight into "Checking your site", then Back shows the address form.
10. Select WordPress manually and enter a WordPress.com source. Verify the WordPress.com choices still appear. A different detected platform or failed analysis must retain the manual WordPress selection. On the confirm screen, an unreachable source (`https://no-such-host.invalid`) or another platform (`wix.com`) shows **Is this a WordPress site?** with a warning and **My site is WordPress, continue**, without the page changing after it loads.
11. On the WordPress.com choices screen, select the top option to migrate into this site from elsewhere. The option requires a resolved Simple or Atomic site with management access, excluding staging and deleted sites; it stays hidden while loading or if lookup fails. Verify address entry opens empty, the entered WordPress.com site becomes the destination (replacing any earlier selection), and the next source is analyzed afresh. Continue with an external WordPress source and verify the confirm screen shows that destination before configuring a migration.
12. With a selected destination, enter its current or default address as the source. Verify the form explains that this is the destination and does not analyze or continue. Check HTTP/HTTPS, `www`, and trailing paths, then enter a different source and verify the error clears and checking continues.

## Owned by

@Automattic/jetpack-avalon

## Context

DOTCOM-18686: shared migration router. DOTCOM-18687: WordPress migration continuation.
