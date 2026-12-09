# Site migration

Shared migration router for source identification, destination selection, and plan selection. WordPress source access and migration execution belong to the Migration Status Dashboard (MSD).

Non-WordPress sources use the existing importer and static-site import routes. Backup upload is deferred and has no entry point in this flow.

## Entry points

- `/setup/site-migration`: the user enters their site address and runs URL/platform analysis before signup or login. Without a destination in the URL, WordPress sources also reach the site checks and plans signed out, and unified checkout creates the account with the site. Picking an existing destination, and every step after checkout, requires login. Static-site import continues to public plan selection the same way.
- Selecting WordPress from the platform list returns to the address form, prefilling any earlier address. Continue keeps the selected WordPress platform and runs the existing analysis to detect WordPress.com hosting. Other detected platforms or analysis failures do not override the manual selection.
- `/setup/site-migration/site-migration-identify?from=<url>&start=true`: hands over an address the user already submitted elsewhere, such as a landing page. Identify checks it once on arrival; going back to identify shows the address form.
  - A link that already looked the source up also carries `platform`, and optionally `host`, `isWpcom=true` and `staticSiteImportable=true` (required for a static source to reach the confirmation). Identify passes those straight on behind Stepper's loader, without a lookup or its form; the submit is recorded with `identified_by=link`.
- `/setup/site-migration/site-migration-check?from=<url>` without `platform` goes to identify with `start=true`, which looks the source up.
- Landing pages built with landpack's `url-analyzer` block (e.g. `/move`) currently run their own analysis and link WordPress sources to `sitePicker?from=<url>&platform=wordpress&start=true`. `initialize` rewrites those to identify, keeping the query, which passes them on to the confirmation. Point the block at identify and drop this rewrite.
- Leftover links to the removed `site-migration-instructions` step (the legacy migration key workflow) are rewritten to identify by `initialize`, keeping their query string.
- Leftover links to the removed `site-migration-how-to-migrate`, `site-migration-upgrade-plan` and `site-migration-import-or-migrate` steps are rewritten to identify by `initialize`. They keep their destination and source, drop `how` and `action=migrate`, and get `start=true` when they carry a source, so identify checks it on arrival.
- `how` (`difm`, `myself`) and `action=migrate` are no longer read; such links run the regular flow. `action=import` still sends sources to the importers.

## Handoff

Every WordPress destination goes through one prepare step (`site-migration-prepare`), which configures the migration and opens the site's migration page:

- Static source (identified as `static_site_importable`): confirm → the `static-site-import` flow's plans step, with the destination when there is one.
- New destination: choose a plan → unified checkout, which creates the site → prepare → site migration page.
- Eligible existing destination: confirm replacement → prepare → site migration page.
- Existing destination needing an upgrade: choose a plan → checkout → prepare → site migration page.
- Preview (behind the `migration/preview-sites` flag, off in production): **Skip for now** on plans (**Skip for now, migrate into a preview site** when the picked destination is a free site) (signing in first if needed) → prepare, which builds a new preview site through the `preview` WoW funnel (`source: migration`) → site migration page. A picked destination is dropped. If the preview can't be created (such as at its limit), plans shows a notice and hides Skip until it's dismissed. Skip's URL carries `preview=1`, so opened without its intent (such as in a tab a sign-in email opened) the prepare step sends the customer to the confirmation, where continuing builds the preview without showing plans again. Picking an existing site or another source drops `preview`. The preview stays hidden until it's bought, and an unpaid one is removed when its review window ends.

Configure saves only `source_url`. It resets migration state, so it runs only for a move this tab committed to. The confirmation (**Replace and continue**) and the plans step (picking a plan) record a per-tab move intent: the source, and the destination, `new` for the site checkout will create, or `preview` for one prepare builds (`declarative-flow/migration/move-intent.ts`). The prepare step consumes it once: it must match the URL's source and destination, and a new site also needs this tab to be back from this flow's checkout, whose markers it clears. Without a matching intent (a reload, a history entry or a link), the prepare step sends the customer back to the confirmation to commit again. A checkout return that names no site goes to the error step. A new site from checkout also records the signup and gets the flow's site settings. MSD owns choosing the source connection and starting the migration; this router does not call the run endpoint. When configure fails, the prepare step offers **Try again**; when a migration is already running or with our team (409), it opens the migration page.

Checkout for an existing destination returns to the prepare step, and cancelling returns to plans with the destination and source context retained. Cancelling unified checkout returns to plans with no site created. Entry attribution, session, and development flags survive the handoff.

## Testing instructions

1. Open `/setup/site-migration` while signed out. Verify the address form, the site checks and plans all work signed out, and that unified checkout asks for an account, creates the site, and lands on the site's migration page in MSD (configured once: reloading the prepare page returns to the confirmation instead of configuring again).
2. Enter a WordPress source. Verify the loading, unreachable, HTTP, and already-on-WordPress.com states as appropriate.
3. Without a destination, **Continue** opens plans; select a plan to create a site. To use an existing site instead, use **Change** on the destination. It's hidden for an account with no sites.
4. Verify the confirm screen: the source (black WordPress logo, "On its current host") over **A new WordPress.com site**, with **Use existing site** only when signed in with sites to pick; with a picked destination, its address ("Your existing WordPress.com site") and **Change** link. The panel shows the source alone (new site) or the source over the destination it replaces. **Replace and continue** configures an eligible destination and opens plans for an ineligible one. **Use existing site** and **Change** open the picker, whose **create a new one** returns to the confirm screen for a new site. The source gets a **Change** link back to address entry only with a problem to fix (unreachable, not WordPress, same site).
5. In a test account, after **Replace and continue** or checkout, verify one configure request containing only the source URL, then the destination's migration page. Do not use a destination with an active migration: configure resets migration state.
6. Verify a configure failure shows **Try again** on the prepare step, which retries it, and that opening or refreshing results/plans does not configure. For a Free destination, verify nothing is configured until checkout completes: abandoning checkout leaves the site untouched.
7. Cancel checkout for an existing Free destination and verify plans retains it; cancelling unified checkout for a new site returns to plans with no site created. Verify Back from the confirm screen after picking a site skips the picker, returning to the confirm screen as it was and then to address entry.
8. With `?flags=migration/preview-sites` where it's off, on plans choose **Skip for now** (with a free destination picked, it reads **Skip for now, migrate into a preview site**). Verify a new preview site is built and configured once, and its migration page opens. Skip again for another source in the same tab and verify it builds another preview rather than reusing the first. With the preview limit reached, verify plans returns with a notice.
9. Verify non-WordPress sources retain their existing routes. Open `/setup/site-migration/site-migration-instructions?siteSlug=<site>&siteId=<id>` and verify it lands on identify with the query string kept.
10. Open `/setup/site-migration/sitePicker?from=<url>&platform=wordpress&start=true&ref=move-lp` (what `/move` sends). Verify a single page load into Stepper's loader, then **Ready to copy**, and Back shows identify's address form. Back on a confirmation opened directly (`site-migration-check?from=<url>&platform=wordpress`) shows the address form too. Repeat with `site-migration-identify?from=<wix-url>&platform=wix&staticSiteImportable=true&start=true` for the Wix confirmation. Open `/setup/site-migration/site-migration-check?from=<url>` and verify identify checks it.
11. Select WordPress manually and enter a WordPress.com source. Verify the WordPress.com choices still appear. A different detected platform or failed analysis must retain the manual WordPress selection. On the confirm screen, an unreachable source (`https://no-such-host.invalid`) or another platform (`wix.com`) shows **Is this a WordPress site?** with a warning and **My site is WordPress, continue**, without the page changing after it loads.
12. On the WordPress.com choices screen, select the top option to migrate into this site from elsewhere. The option requires a resolved Simple or Atomic site with management access, excluding staging and deleted sites; it stays hidden while loading or if lookup fails. Verify address entry opens empty, the entered WordPress.com site becomes the destination (replacing any earlier selection), and the next source is analyzed afresh. Continue with an external WordPress source and verify the confirm screen shows that destination before configuring a migration.
13. With a selected destination, enter its current or default address as the source. Verify the form explains that this is the destination and does not analyze or continue. Check HTTP/HTTPS, `www`, and trailing paths, then enter a different source and verify the error clears and checking continues.
14. Open `/setup/site-migration/site-migration-how-to-migrate?siteSlug=<site>&siteId=<id>&from=<wordpress-url>&how=difm` and verify it lands on identify, checks the source, and opens the confirm screen with that destination. Without `from`, verify it shows the address form. Repeat with `site-migration-upgrade-plan`.
15. Enter a Wix or Squarespace address. Verify the confirmation names the platform, has no destination **Change** link, and **Copy my site** opens `/setup/static-site-import/plans` with `from` and `platform`.

## Owned by

@Automattic/jetpack-avalon

## Context

DOTCOM-18686: shared migration router. DOTCOM-18687: WordPress migration continuation.
