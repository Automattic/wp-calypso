# Directory Structure

## Top Level

- `app/`: the shell, with what every page needs and no area owns. `app/router/` holds the root route and builds the route tree.
- `app-dotcom/`, `app-a4a/`: each app's config and the parts of the shell that differ between apps, so shared code reads a config property instead of checking which app it's in.
- `sites/`, `domains/`, `emails/`, `account/`, `billing/`, `plugins/`, `agency/`, `agency-client/`: areas.
- `components/`, `hooks/`, `utils/`, `types/`, `images/`: code shared across areas.
- `docs/`, `eslint-rules/`, `test-utils/`, `section.ts` and the config files: the Dashboard's docs, its lint rules, its test helpers, and constants Calypso's server reads.

`agency/` and `agency-client/` predate this layout. Don't copy them.

## Screens

Dotcom's screens live in `app-dotcom/routes/`, in folders that follow the URL, with a route parameter's folder named for the thing it identifies. A route folder holds only:

- `route.ts`: the route for the folder's URL, and its index route when it has one (`route.tsx` if it has JSX)
- `index.tsx`: the screen
- `layout.tsx`, `error.tsx`: the route's layout and error components, when it has them
- `style.scss`: the screen's stylesheet, when only that screen uses it
- `test/`: `index.test.tsx` for the screen (`index.test.ts` if it has no JSX), `layout.test.tsx` for the layout and `route.test.ts` for the route's wiring
- the folders of the URLs below it

Everything else a screen uses lives in an area.

`app-dotcom/routes/tree.tsx` puts the routes together.

A4A's routes live in `app-a4a/routes/`, in folders that follow the URL the same way, and `app-a4a/routes/tree.ts` puts them together. Their screens are still in `agency/` and `agency-client/`.

### Naming

- A route is named for its URL, with the segments in order, the action last and `Route` at the end: `/sites/$siteSlug/settings/crontab/add` is `siteSettingsCrontabAddRoute`. The first segment names the area: `site`, `domain`, `emails`, `plugins`. Under `/me` the section does instead: `billing`, `preferences`, `security`. The exception is `meNotifications`, which would otherwise clash with `/notifications`.
- A parameter for one item of a list replaces the list with its singular: `siteRoute`, `domainRoute`, `siteBackupRoute`, `billingPurchaseRoute`. A parameter at the end of the URL is left out: `domainForwardingEditRoute`.
- An index route adds `Index`: `siteSettingsCrontabIndexRoute`. The exceptions are `siteOverviewRoute` and `domainOverviewRoute`.
- Acronyms of three or more letters are written like words (`Php`, `Dns`, `Sms`, `Mcp`). Two-letter acronyms stay in capitals (`AI`).
- The screen is `export default function`, named after its route with `Screen` in place of `Route` and without `Index`: `SiteSettingsCrontabScreen`. Layout and error components follow the same pattern, ending in `Layout` and `Error`: `SiteLayout`, `SiteError`.
- `createLazyRoute()` takes the route's name in kebab case, without `Route`: `site-settings-crontab-index`.
- The top-level `describe()` of a screen's test is the screen's name in angle brackets: `<SiteSettingsCrontabScreen>`.

## Areas

Areas hold the building blocks screens are made of: one folder per feature, named for the concept rather than a URL or a menu.

```text
<area>/
├── <feature>/
│   ├── components/<component>/   index.tsx, style.scss, test/, helper subcomponents and other single-file helpers, images included
│   ├── hooks/                    one file per hook
│   ├── dataviews/                one file per DataViews or DataForm config, named for the list or form when there's more than one
│   ├── utils.ts or utils/        one file per topic in utils/, not both
│   ├── images/                   images that a screen or more than one component shows
│   ├── test/                     tests of the feature's own files, such as utils.ts
│   └── types.ts, constants.ts
├── components/, hooks/, …        what the area's features share, in the same layout
└── variables.scss                Sass values that stylesheets in more than one feature share
```

A feature has only the parts it needs, and no other folders.

A component that renders no markup of its own uses `index.ts` instead of `index.tsx`.

A helper subcomponent that needs styles imports its own stylesheet, named after it: `<subcomponent>.tsx` imports `<subcomponent>.scss`.

A component's `index.tsx` can also export the subcomponents meant to be used inside it, such as a menu's items, each by name rather than with `export *`.

Put code at the narrowest scope that uses it, in the area that owns its data rather than the one that shows it.

## Import order

Imports go down this list, never up. The `dashboard/import-order` lint rule enforces it.

1. `app-a4a/`
2. `app-dotcom/`
3. `agency/`, `agency-client/`
4. `plugins/`
5. `sites/`
6. `billing/`
7. `domains/`, `emails/`
8. `account/`
9. `components/`, `hooks/`, `utils/`, `types/`, `images/`

Anything may import `app/`, and the `route.ts` and `tree.tsx` files under `app-dotcom/routes/`, which define the routes. In `app/`, only the shell files that put areas together import areas.
