# bilmur-spa

This library wraps `bilmur-spa.min.js`, a Single Page Application-friendly version of Bilmur, Automattic's RUM (Real User Metrics) data collection tool. It handles the hard navigation duties of regular `bilmur`, but also introduces dedicated soft navigation functionality, thus providing a clearer picture on overall performance in SPAs.

`bilmur-spa.min.js` is built to be used as a library, not as a standalone script. It's served as an ES module, and it's the consumers' responsibility to import it, initialise it, and notify when navigations start and end, as well as what to name them. `bilmur-spa.min.js` then combines this information with browser-based measurements to beacon a number of performance metrics for the explicitly-declared soft navigation.

In Calypso, this library (`lib/bilmur-spa`) wraps `bilmur-spa.min.js`, importing it at runtime (it's not bundled) and handling communication with it. Clients should call `loadBilmurSpa()` at boot and use `startNavigation()` and `completeNavigation()` to signal when navigations start and end. `setRouteName()` renames a navigation that has started, when a better name is only available later.

This functionality is behind the `bilmur-spa` feature flag. When the flag is enabled, a `<meta id="bilmur">` configuration tag is added to the page, for `bilmur-spa.min.js` to read. Another flag, `bilmur_spa_beacon_origin`, sets the origin to which to send the beacons, which is helpful to prevent them from reaching production when testing in a development environment.

## Main app

The main app's integration is in two files. `calypso-router.tsx` has helper methods for clients that use `@automattic/calypso-router` and render through `calypso/controller/web-util`:

- `createNavigationStartMiddleware( getRouteName, getMatchedRouteName )` creates the route middleware that signals the start of each navigation, named by `getRouteName`. `getMatchedRouteName` is optional, and renames the navigation once a route renders.
- `withNavigationComplete()` wraps the layouts that routes render, and signals the navigation as complete.
- `#primary` is the route region (the region of the document where routes get rendered), marked with `data-bilmur-route-region` in both layouts.

`main-app.ts` has the main app's middleware, `trackNavigationStart`. Section names are initially drawn from the section alone (e.g. `/reader/*`). Once the section loads and a specific pattern gets matched, the pattern gets used instead (e.g. `/reader/feeds/:feed_id`), so any navigation that reports after this point will use the better name. Locales are left out of the route name in both cases.

The Dashboard backport screens (site list, site overview, site settings and site-level purchases) render into their own React root, which only happens after Calypso's layout commits. This means that `route_dom_time` comes before the content on these routes, so use `route_last_render` or the paint fields (`route_last_paint` and `route_largest_paint`) for them instead.

## Login

Login is built from the same router, `render()` and logged-out layout as the main app, so it shares `calypso-router.tsx` with it. `client/landing/login/bilmur-spa.ts` has its middleware, which names a navigation after the path it leads to, without its locale (e.g. `/log-in/authenticator`), since Login has no sections to tell its screens apart.

## Dashboard

`client/dashboard/app/bilmur-spa.ts` handles the integration with the Dashboard, in all of its variants:

- `trackNavigations( router )` subscribes to the router. `onBeforeNavigate` signals the start of a navigation, which gets named after the id of the route it leads to (e.g. `/sites/$siteSlug/settings`), and `onRendered` signals it as complete. Only a change of path counts as a navigation, same as for the Dashboard's page views, since search params hold the state of a page (e.g. its filters).
- The root route's `<main>` is the route region. It's set through `setRouteRegion()` as its ref, and not with the `data-bilmur-route-region` attribute, because very slow navigations replace the element, and `bilmur-spa.min.js` only looks the attribute up when a navigation starts.

## Stepper

`react-router.tsx` has helper methods for React Router-based clients (like Stepper):

- `trackNavigationStart()` signals the start of a navigation. `StepRoute` calls it while it renders, since that happens as soon as the router has a new location, before the step's code has loaded. The navigation gets named after its flow and step (e.g. `/setup/onboarding/domains`). Only a change of pathname counts as a navigation, same as for Stepper's page views, since the query string holds the state of a step.
- `<NavigationComplete>` goes after the step's content in `StepRoute`, and signals the navigation as complete once that content is in the DOM.
- `#wpcom` is the route region, set through `setRouteRegion()` at boot. Steps and the loading screens between them replace each other at the top of that element, so there's nothing closer to them that stays in place.

## Subscriptions

Subscriptions also uses React Router, so it relies on the helpers in `react-router.tsx`. `client/landing/subscriptions/bilmur-spa.tsx` handles the integration through `<TrackNavigations>`, which wraps the app's routes:

- It signals the start of a navigation when it renders, and signals the navigation as complete once the route is in the DOM. Navigations use the same names as page views, which leave out the locale (e.g. `/subscriptions/site/:blogId`). Only pathname changes count as navigations.
- `/subscriptions` is just a redirect to the Sites tab, so navigations don't complete there. This way, when the page loads at `/subscriptions`, the redirect is part of the page load.
- `#wpcom` is the route region, set through `setRouteRegion()` at boot, since pages replace each other at the top of that element.

## Developing

There is only one build of `bilmur-spa.min.js`, which is meant to be used in both production and development environments. To avoid polluting production with dev data, and to allow for easier debugging, the development configs set `bilmur_spa_beacon_origin` to `/` and pass that to `bilmur-spa.min.js` via its `beaconOrigin` parameter. This way, beacons still get sent, but to the page origin and not the production endpoint.

To start a development server with `bilmur-spa` enabled, and with beacons sent to the dev server:

```bash
ENABLE_FEATURES=bilmur-spa yarn start
```

`yarn start` serves the Dashboard, Stepper and Login too. To serve the Dashboard alone:

```bash
ENABLE_FEATURES=bilmur-spa yarn start-dashboard
```

The reports go to `/boom.gif` (page load, i.e., hard navigation) and `/spa-day.gif` (soft navigations). The dev server replies with a 404, since these resources don't exist in dev and there's no special handling for them.

A navigation's report is sent when the next one starts or the page is hidden. Chrome sends them with `fetchLater()`, which don't get shown in the network panel; run `window.fetchLater = undefined` in the console to see the reports of later navigations there.
