Routing in the Dashboard uses TanStack Router. Read `client/dashboard/docs/router.md` and
`client/dashboard/docs/links.md` before flagging a convention.

- Link to Dashboard routes with the route's `fullPath` or `dashboardLink()`, not a hardcoded string, and to
  classic Calypso with `wpcomLink()`. A hardcoded path drifts from the route and 404s when it moves.
- Every link to `/checkout` carries `redirect_to` and `cancel_to`; `/setup/plan-upgrade` needs `cancel_to`.
- Screens get path and search params as props from their route component. Only route components in
  `app/router/` read route objects (`someRoute.useParams()`, `someRoute.useSearch()`). Flag new
  `useParams( { strict: false } )` calls, and new route-object reads below a screen; older code in
  `domains/`, `emails/`, `me/`, `plugins/` and `agency/` still does this and is not a finding.
- Search params are declared in `validateSearch`; numeric ones arrive as numbers. One-shot params are read
  with `useConsumeSearchParams`. Make one `router.navigate({ search, replace: true })` per event.
  Outside tests, don't write the URL with `window.history`.
- Redirect with `dashboardRedirect`, not `redirect` from `@tanstack/react-router`.
- `beforeLoad` guards skip `cause === 'preload'`, redirect with `redirectAsNotAllowed()`, must not throw,
  and check the same condition the API checks.
- A loader that throws renders the error page. Optional data in a loader is caught.
- Removing or renaming a route needs a redirect from the old path.
- Opening and closing an in-route modal must use the same push or replace, or Back leaves duplicate entries.
