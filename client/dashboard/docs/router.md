# Router and Route Management

## Overview

The dashboard uses the [@tanstack/react-router](https://tanstack.router.dev/) library for routing. This is a modern, type-safe routing solution that provides a declarative API for defining routes, with support for features like nested routes, loaders, and more.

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

1. Create the screen as the default export of `index.tsx` in the `app-dotcom/routes/` folder that follows the route's URL, as [Directory Structure](./directory-structure.md#app-config-and-screens) describes.
2. Create the route in its section's file in `app/router/` (e.g., `app/router/sites.tsx`), lazy-loading the screen and passing it its params, as in [Reading Params and Search Params](#reading-params-and-search-params), and add it to that file's `create…Routes()` list.
3. Define loaders for any data requirements.

## Reading Params and Search Params

A4A and Classic render many of dotcom's screens and components in their own route trees, so only a route's component may depend on which tree it's in. A screen is the component that a route's component renders, such as the default export of a file under `app-dotcom/routes/`.

- **Screens** get their path params and search params as props. The route's component reads them from its own route objects and passes them in. A screen takes only the search params it uses itself. Declare those search params in the route's `validateSearch`, as the dashboard's `AGENTS.md` requires, and type the screen's `search` prop with what it returns.
- **Hooks and components below a screen** get path params as props, and read search params with `useSearch( { strict: false } )`. They change search params with `router.navigate`, and read and remove one-shot params with `useConsumeSearchParams`.
- **Only route components in `app/router/` read route objects**: `someRoute.useParams()`, `someRoute.useSearch()` and `useSearch( { from: someRoute.fullPath } )`. In a tree without that route, the route has no ID, so the call falls back to the nearest match: it works by accident, and throws once the route is in the tree but not matched.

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

The app's sidebars render outside any route's component, and only while their section's route matches, so they read that route's params from its route object. The screens under `app-dotcom/routes/domains/`, `emails/`, `me/` and `plugins/`, and some code in `domains/`, `billing/`, `notifications/` and `agency/`, were written before this rule and still read route objects. Don't copy it.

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

For current examples, search `app/router/` for `redirectAsNotAllowed`.
