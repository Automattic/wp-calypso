# app-dotcom/routes

Dotcom's screens, in folders that follow the URL. See [docs/directory-structure.md](../../docs/directory-structure.md#app-config-and-screens) for what a route folder holds.

- Put a new screen in the folder that follows its URL, and the components, hooks and utils it's built from in a feature area. Don't add `components/`, `hooks/` or `utils/` folders here.
- The routes themselves still live in `client/dashboard/app/router/`, which lazy-loads each screen from here.
- A screen takes its path params and search params as props and never reads a route object. See [Reading Params and Search Params](../../docs/router.md#reading-params-and-search-params).
- A4A (`app/router/agency.tsx` and `agency/sites/`) and Classic (`client/sites/v2/` and `client/my-sites/purchases/v2/`) render some of these screens through their own routes. Before changing a screen's props or moving it, search for its path there and update them in the same change.
