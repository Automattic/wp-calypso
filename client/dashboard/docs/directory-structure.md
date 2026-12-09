# Directory Structure

## Top Level

- `app/`: the shell, with what every page needs and no area owns. Routes live in `app/router/` and lazy-load each screen.
- `app-dotcom/`, `app-a4a/`: each app's config and the parts of the shell that differ between apps, so shared code reads a config property instead of checking which app it's in.
- `sites/`, `domains/`, `emails/`, `account/`, `billing/`, `plugins/`, `agency/`, `agency-client/`: areas.
- `components/`, `hooks/`, `utils/`, `types/`, `images/`: code shared across areas.

`agency/` and `agency-client/` predate this layout. Don't copy them.

## Screens

Dotcom's screens live in `app-dotcom/routes/`, in folders that follow the URL, with a route parameter's folder named for the thing it identifies. A route folder holds only:

- `index.tsx`: the screen
- `layout.tsx`, `error.tsx`: the route's layout and error components, when it has them
- `style.scss`: the screen's stylesheet, when only that screen uses it
- `test/`: `index.test.tsx` for the screen and `routes.test.ts` for the route's wiring
- the folders of the URLs below it

Everything else a screen uses lives in an area.

## Areas

Areas hold the building blocks screens are made of: one folder per feature, named for the concept rather than a URL or a menu.

```text
<area>/
├── <feature>/
│   ├── components/<component>/   index.tsx, style.scss, test/, helper subcomponents and other single-file helpers
│   ├── hooks/                    one file per hook
│   ├── dataviews/                one file per DataViews config, named for the list when there's more than one
│   ├── utils.ts or utils/        one file per topic in utils/, not both
│   └── types.ts, constants.ts
└── components/, hooks/, …        what the area's features share, in the same layout
```

A feature has only the parts it needs, and no other folders.

A helper subcomponent that needs styles imports its own stylesheet, named after it: `<subcomponent>.tsx` imports `<subcomponent>.scss`.

A concept that's only one component goes in the area's `components/` until it grows.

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

Anything may import `app/`. In `app/`, only the shell files that put areas together import areas.
