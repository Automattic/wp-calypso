# static-site-import flow (retired)

Static sources (Wix, Squarespace and similar) now move through the `site-migration` flow: its
confirmation, plans and prepare step, then the site's Overview in the dashboard. See
`../site-migration-flow/README.md`.

This flow only keeps old links working. Opening any of its URLs, including checkout returns from
before the move, sends the customer to `site-migration`'s identify step with the same query and
`start=true`, which checks the source and opens the confirmation. `canUseStaticSiteImport()` in
`declarative-flow/migration/static-import.ts` decides which sources the static import takes.

## Feature flag

`migration/non-wordpress-source`. With it off, the flow isn’t registered.

## Owned by

@Automattic/dotcom-stepper
