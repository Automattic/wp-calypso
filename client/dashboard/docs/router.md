# Router and Route Management

## Overview

The dashboard uses the [@tanstack/react-router](https://tanstack.com/router/latest) library for routing. This is a modern, type-safe routing solution that provides a declarative API for defining routes, with support for features like nested routes, loaders, and more.

## Architecture

The router follows these key principles:

1. **Configuration-based**: Routes are created based on the `AppConfig` that's passed to the router
2. **Lazy-loaded**: Each route is lazy-loaded using dynamic imports to optimize performance
3. **Data-fetching**: Routes use loaders to prefetch necessary data while components can use Tanstack Query for secondary data fetching. Preloading loader data relies on Tanstack Query's as well in order to support local caching. The loader refreshes the data if it is stale.
4. **Nested routing**: Routes are organized hierarchically.

## Data Fetching with Loaders

Routes use loaders to prefetch data before rendering. This ensures that components have necessary data available when they mount. The implementation leverages React Query's `queryClient` for caching:

```typescript
loader: () =>
  queryClient.ensureQueryData(userSettingsQuery()),
```

later the component can use the `useQuery` hook to access the data:

```typescript
const { data: profile } = useQuery( userSettingsQuery() );
```

If a loader throws, the route renders the error page instead of the screen. Only await what the screen needs, and check access before a request that may be refused, or `.catch()` it.

## Adding New Routes

To add a new route to the dashboard:

1. Create the screen as the default export of `index.tsx` in the `app-dotcom/routes/` folder that follows the route's URL, as [Directory Structure](./directory-structure.md#screens) describes.
2. Create the route in `route.ts` next to the screen (`route.tsx` if it has JSX). Its `getParentRoute` returns the route from the parent folder's `route.ts`. Lazy-load the screen with `.lazy()`, `import( '.' )` and `createLazyRoute()`, as in [Reading Params and Search Params](#reading-params-and-search-params), and pass a site screen its params. Set an error component in `createRoute()` with `errorComponent: lazyRouteComponent( () => import( './error' ) )`, so that it can render when `beforeLoad` throws before the lazy route has loaded. Name all of these as [Directory Structure](./directory-structure.md#naming) describes.
3. Add the route to its section's list in `app-dotcom/routes/tree.tsx`. Only `tree.tsx` calls `addChildren()`, so a parent route never imports its children, and route files never import each other in a cycle. The one exception is `sites/site/route.tsx`, whose `beforeLoad` reads the ids of the domains and site-building-in-progress routes through `getDifmLiteAllowedRoutes()`, a function so that the cycle is only followed when it runs.
4. Define loaders for any data requirements.

`route.ts` and `tree.tsx` are in the main bundle, so they import screens only through `import()`. A static import would put the screen in the main bundle with no error. `import type` is fine.

## Reading Params and Search Params

A4A and Classic render dotcom's site screens, the ones under `app-dotcom/routes/sites/`, in their own route trees. So a site screen, and everything it renders, never reads a route object: `someRoute.useParams()`, `someRoute.useSearch()` or `useSearch( { from: someRoute.fullPath } )`. In a tree without that route, the route has no ID, so the call falls back to the nearest match: it works by accident, and throws once the route is in the tree but not matched. Instead:

- **The route's component** reads the params from its route objects and passes the screen the ones it uses as props. Declare the search params in the route's `validateSearch`, as the dashboard's `AGENTS.md` requires, and type the screen's `search` prop with what it returns.
- **Hooks and components below the screen** get path params as props, and read search params with `useSearch( { strict: false } )`. They change search params with `router.navigate`, and read and remove one-shot params with `useConsumeSearchParams`.

```tsx
export const sitePlansRoute = createRoute( {
	getParentRoute: () => siteRoute,
	path: 'plans',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/plans' ).then( ( d ) =>
		createLazyRoute( 'site-plans' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ sitePlansRoute.useSearch() }
				/>
			),
		} )
	)
);
```

Don't call `useParams( { strict: false } )`: its type is a cast, and it returns `{}` in component tests, whose router has no `$siteSlug` route.

Before changing a site screen's props or moving it, update the routes that render it in `app-a4a/routes/sites/site/` and `client/sites/v2/`.

Other screens render only in dotcom's tree, or with dotcom's route objects, and may read their own route objects. So may the app's sidebars, which render outside any route's component, and only while their section's route matches.

## Authorization and Protection

By default, the whole dashboard is protected and the user must be logged in to access it. Routes that need more than that, such as a feature flag, a plan feature or a permission, check it in `beforeLoad` and send users who don't qualify to the nearest page they can use:

```typescript
export const siteSettingsFeatureRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: 'feature',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		// Stands for the route's own access check, which resolves to `false` if its lookup fails.
		if ( ! ( await hasAccess() ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
} );
```

- **Skip preloads**, so the check only runs on a real navigation, not on link hover.
- **Redirect with `redirectAsNotAllowed()` to a route's `fullPath`**, not a hand-built URL. It shows the not-allowed notice and keeps the destination in sync with the route definition.
- **Don't let the check throw.** An error from `beforeLoad` leaves the routes below it pending forever. Treat a failed lookup as not allowed.
- **Check what the API checks.** Flags switch per environment, and dev and stage builds turn many on for every user. If the endpoints only serve some users, the guard and every link to the route need the same check, ideally from one shared helper.

For a recent two-step login, call `redirectIfTwoStepReauthRequired()` when `cause === 'enter'`; it ignores its own failures.

For current examples, search `app-dotcom/routes/` for `redirectAsNotAllowed`.
