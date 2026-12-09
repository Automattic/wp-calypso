# Directory Structure

## Top Level

- `app/`: the shell
- `app-dotcom/`, `app-a4a/`: app config, and dotcom's screens
- `sites/`, `domains/`, `emails/`, `account/`, `billing/`, `plugins/`, `agency/`, `agency-client/`: feature areas
- `components/`, `hooks/`, `utils/`, `types/`, `images/`: shared code
- `docs/`, `eslint-rules/`: documentation and lint rules

`agency/` and `agency-client/` predate this structure and haven't been moved into it yet. Don't copy their layout.

## App shell

`app/` holds what every page needs and no single feature owns: routing, layout, auth, analytics, snackbars, the omnibar, the sidebars and similar services. It sits outside the feature areas so that all of them can use it without depending on each other.

## App config and screens

`app-dotcom/` and `app-a4a/` hold each app's config and the parts of the shell that differ between apps, such as A4A's omnibar and help center, so shared code can read a config property instead of checking which app it's in.

`app-dotcom/routes/` holds dotcom's screens, in folders that follow the URL. A folder named after a route parameter uses the thing's name: `site/` for `$siteSlug`, `domain/` for `$domainName`. The screen for `/sites/$siteSlug/settings/php` is `app-dotcom/routes/sites/site/settings/php/index.tsx`. A route folder holds only:

- `index.tsx`: the screen for the folder's URL
- `layout.tsx`: the route's layout component, when it has one
- `error.tsx`: the route's error component, when it has one
- `style.scss`: the screen's stylesheet, when only that screen uses it
- `test/`: `index.test.tsx` for the screen and `routes.test.ts` for the route's wiring
- the folders of the URLs below it

Everything a screen is built from lives in a feature area. Routes still live in `app/router/`, which lazy-loads each screen.

## Feature areas

A feature area groups code by what it's about, and holds no screens. Inside an area, group code into sub-features named for a concept, not for a URL or a menu. Settings is a menu, so each settings page is its own sub-feature: the PHP settings code is in `sites/php-version/`, not `sites/settings/php/`.

- **A concept with its own page** gets a sub-feature, even when its page's summary is the only code left in it, such as `sites/defensive-mode/components/defensive-mode-summary/`. A concept with several pages has one sub-feature: the Deployments page and the repositories settings are both in `sites/deployments/`.
- **A single component with no page** that is the only code for its concept goes in the area's `components/`, such as `sites/components/email-block-notice/`, with any hook or util that only it uses in its `index.tsx`. When the concept gets a second component, hook or util, or a page, give it a sub-feature and move them all there.

Keep it to two levels, area then sub-feature, so paths stay short and predictable. The deepest path is `sites/backups/components/backup-card/index.tsx`. A sub-feature has only the folders and files it needs, and an area has the same ones for what its sub-features share:

- `components/`: one folder per component, holding its `index.tsx`, `style.scss`, `test/` and single-file helpers. No category folders such as `cards/`, `modals/` or `lib/`.
- `hooks/`: one file per hook.
- `dataviews/`: a list's DataViews config, such as its fields and its default view, one file each. When a sub-feature has more than one list, name the files for the list, such as `deployment-fields.tsx` and `repository-views.ts`.
- `utils.ts`: its utils. When it grows into several large groups, split it into a `utils/` folder with one file per group, named for what the group is about, such as `sites/apm/utils/timeframe.ts`. Don't keep both.
- `types.ts`, `constants.ts`: its types and constants.

When a folder passes about 30 entries, split the sub-feature into siblings.

Put code at the narrowest scope that uses it (one sub-feature, then the area, then the shared top-level folders) and in the area that owns its data rather than the one whose page shows it.

Imports go one way, down this list, so areas don't end up depending on each other in circles:

1. `app-a4a/`
2. `app-dotcom/`
3. `agency/`, `agency-client/`
4. `plugins/`
5. `sites/`
6. `billing/`
7. `domains/`, `emails/`
8. `account/`
9. `components/`, `hooks/`, `utils/`, `types/`, `images/`

`app/` sits outside the list: everything may import its services, and only the shell files that put areas together, such as the sidebars and the omnibar, import areas back. The `dashboard/import-order` lint rule checks the order between the folders in the list.
