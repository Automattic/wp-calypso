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

- The iframe stays narrow on desktop too, and modals, popovers and other overlays render inside it. Check them at the iframe's size, not only at phone width in the Dashboard.
- A feature reaches the iframe only when the page that embeds it lists the feature in the iframe's `features` parameter (read in `src/standalone-app/index.jsx`), and only after a release build.
- If you can't sync a build to a sandbox, say in the PR that the iframe wasn't checked, and give the steps to check it.
