# Notifications

The notifications panel and the Dashboard's full notifications page. Read [README.md](README.md) for building, syncing to a sandbox and the iframe's messages.

## Where it renders

The same code renders in several hosts, and each ships separately. A change can look right in one host and break in another, so check it in every host it reaches, at desktop and phone width (see the verify skill).

| Host                                                                | Entry point                                                                                       | Where to check it                  |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Dashboard bell panel                                                | `client/dashboard/app/notifications` loads `src/app`                                              | Local dev server or Calypso Live   |
| Dashboard full page (`/notifications`)                              | `client/dashboard/app-dotcom/routes/notifications` loads `src/inbox`                              | Local dev server or Calypso Live   |
| Classic Calypso panel and the Reader's `/reader/notifications` page | `client/notifications` loads `src/app` with `notifications/redesign`, otherwise `src/panel`       | Local dev server or Calypso Live   |
| Iframe on P2s and other WordPress.com pages                         | `src/standalone-app` (served from `/notifications/app/`), or `src/standalone` for the older panel | A sandbox, after `yarn dev --sync` |

## The iframe

- Hosts that support clipping can give the standalone app the full viewport. Check overlays in both the full viewport and the narrow legacy iframe.
- The page that embeds the iframe chooses its features with the `features` parameter (read in `src/standalone-app/index.jsx`). Without the parameter, as on Jetpack and Atomic sites, the iframe uses its defaults. Either way, a change reaches the iframe only after a release build.
- On Jetpack and Atomic sites, the bell script that hosts the iframe (`admin-bar-v2.js` and `.css` in wpcom's notes mu-plugin) loads from the CDN under Jetpack's weekly cache key (`JETPACK_NOTES__CACHE_BUSTER`). A wpcom change to it can take until the next week to reach those sites, so the iframe can meet an older host for a few days, for example one without clipping support. Rule that out before treating a Jetpack-only difference as a bug.
- If you can't sync a build to a sandbox, say in the PR that the iframe wasn't checked, and give the steps to check it.
