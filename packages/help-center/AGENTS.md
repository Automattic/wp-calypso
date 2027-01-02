# Help Center

## Package Overview

`@automattic/help-center` is the shared component library for WordPress.com's in-app support experience. It runs in three environments:

1. **Calypso** — embedded directly as a React component in the WordPress.com dashboard.
2. **Simple sites** — loaded via `widgets.wp.com` as a Gutenberg editor plugin and wp-admin bar menu item.
3. **Atomic sites** — same as Simple when the site is connected to Jetpack. Falls back to a minimal link to wp.com/help when disconnected.

Most code lives here in `packages/help-center/`. The `apps/help-center/` app handles building and deploying the webpack bundles that serve Simple and Atomic sites.

## Backend

The Help Center backend lives in `jetpack-mu-plugin` (outside this repo). It is responsible for:

1. **Loading the Help Center** in wp-admin, the block editor, `/support`, and `/forums` — it enqueues the webpack bundles built by `apps/help-center/` from `widgets.wp.com`.
2. **Registering the `/help-center/*` REST API endpoints** used on Atomic sites when `canAccessWpcomApis()` returns `false`. These proxy requests to the WPcom REST API so the same frontend code works in both contexts.

Any change that requires new API endpoints, different API behavior, or loading the Help Center in a new context requires work in `jetpack-mu-plugin`, not in this repo.

## Architecture

### State Management

Help Center uses WordPress `@wordpress/data` stores and TanStack Query for server state. Data-fetching hooks live in `src/data/`.

### Key Directories

```
src/
├── index.ts              # Entry point & exports
├── components/           # React components (Help Center UI)
├── hooks/                # Custom React hooks
├── data/                 # Data-fetching hooks (TanStack Query, support tickets, site analysis)
├── contexts/             # React contexts
├── types/                # TypeScript type definitions
├── constants.ts          # Shared constants
├── stores.ts             # WordPress data store registrations
├── query-client.ts       # TanStack Query client setup
├── route-to-query-mapping.ts  # URL-to-search-query mapping for contextual articles
├── styles.scss           # Global styles
└── test/                 # Unit tests
```

### How Changes Flow to Simple/Atomic

Changes in `packages/help-center/src/` are consumed by `apps/help-center/` via its webpack entry points. The app bundles the package into 8 separate JS files (e.g., `help-center-gutenberg.min.js`, `help-center-wp-admin.min.js`) deployed to `widgets.wp.com/help-center/`. Jetpack enqueues these bundles on WordPress.com Simple and Atomic sites.

## Testing

### Unit Tests

```bash
# Run from repo root
yarn test-packages packages/help-center
```

Test files live in `src/test/` and alongside source files.

### Sandbox Testing (Simple/Atomic)

To verify changes on Simple and Atomic sites you only need to sandbox `widgets.wp.com` — the sites themselves do not need sandboxing:

1. Sandbox `widgets.wp.com`.
2. Run `cd apps/help-center && yarn dev --sync` — this builds the webpack bundles and syncs them to your sandbox.
3. Visit any Simple or Atomic site and verify the Help Center works correctly.

See `apps/help-center/AGENTS.md` for more details on the build/sync layer.

## PR Guidelines

**Every PR touching `packages/help-center/`** must include testing instructions for both Calypso and Simple/Atomic environments:

### How to Test Template

```markdown
## How to Test

### Calypso

1. Run `yarn start`.
2. Open the Help Center and verify [describe expected behavior].

### Simple/Atomic

1. Sandbox `widgets.wp.com`.
2. Run `cd apps/help-center && yarn dev --sync`.
3. Visit any Simple or Atomic site (the site itself does not need sandboxing).
4. Open the Help Center and verify [describe expected behavior].
```

This "always include both" rule exists because nearly everything in `packages/help-center/src/` flows through to the Simple/Atomic bundles. Missing sandbox testing steps is costly; including them when not strictly needed is cheap.

## Conventions

- **i18n**: Use `@wordpress/i18n` for all user-facing strings. New strings won't be translated on Atomic until the next `jetpack-mu-plugin` release (twice daily).
- **Components**: Prefer `@wordpress/components` over custom UI primitives.
- **Data fetching**: Use TanStack Query hooks in `src/data/`. Follow existing patterns. See the API Endpoints section below for full details.
- **Styling**: SCSS. Global styles in `src/styles.scss`.

## Embedded from its own page

On WoA sites the Help Center can run on a WordPress.com page of its own, which wp-admin shows in a frame or in a small separate window. It then uses the visitor's own WordPress.com session, as the panel already does in Calypso and on Simple sites, which keep the panel.

- **The page (the app)**: `wordpress.com/widgets/help-center/`, a static page built by `apps/help-center` (`help-center-app.jsx`) that shows only the Help Center, with `fullScreen` set. The same page is the frame and the window, and tells them apart by whether it has a parent (`getEmbedMode()`). A frame keeps the minimize and close controls (`hasPanelControls`); a window has its own. It takes a `siteId`, and a window also a `link` to a WordPress.com support doc. A site the visitor isn't a member of is ignored. In a frame it shares the panel's saved open state, so it reopens by itself on a new page as the panel does; a window is always open, so it keeps that state to itself, and opens on the screen the Help Center was last left on anywhere. No link loads in the page's place, which would take the Help Center away: `src/embed/links.ts` makes every link that would replace the page open in a new tab, in a chat too, and support guides mark theirs as doing so (`openLinksInNewTab`).
- **The page that shows it (the host)**: `src/embed/host.ts`, with no dependencies, bundled into the `*-embed` entry points of `apps/help-center`. `jetpack-help-center` loads them on WoA sites behind its `help-center-iframe-popup` feature flag. Before the first click the host asks `wordpress.com/widgets/3rd-party-cookie-check/` whether WordPress.com's cookies reach a frame on its page: it uses the frame if they do, and the window if they don't. It also falls back to the window when the app says it can't run or the frame never loads, and remembers the answer for a while, because a window only opens from the click itself. With `preload` it loads the frame out of sight once the page is idle, so the app can say whether the Help Center was left open and how many messages are unread. The frame is dragged by its header, as the panel is: a cross-origin frame can't follow a drag from inside, so the app says where its handle is and the host lays its own over it. The host also does what a frame can't do from inside: it closes on Escape pressed on the page, gives the focus back to what opened it, puts on the tab the title a screen in the frame has (a chat with a person), and hands the app the two things the Help Center reads from a page's URL (`flags=wapuu`, `ref=woocommerce-com`). The frame is allowed `autoplay`, for the chat's sounds. When a message from support comes in while the person is away (the tab is hidden, or a window has lost the focus), the app blinks its title with a notice until they are back (`src/embed/title.ts`); in a frame that title reaches the tab like any other. The host tells the page what came of each try to show the Help Center (`onEvent`): it opened, or it failed because the browser blocked the window or the frame, or the app took too long or can't run. The launcher records that as `calypso_helpcenter_embed_opened` and `calypso_helpcenter_embed_failed`, after the click its entry points record as the panel's do (`calypso_inlinehelp_show`), all with the `embed_mode` in use.
- **The messages**: `src/embed/protocol.ts`. The app says `listening`, the host answers `hello`, and the app checks that message's origin before it answers `ready` or renders anything in a frame (`src/embed/app.ts`, `src/embed/use-embedded-help-center.ts`). The origin must be the site named by `siteId`. Any other host only learns that the app is `unavailable`. A host can open the Help Center, a support doc or the chat, close it, and say which page it is and which block is selected so the guides match. Nothing else: a route could start a chat or fill in a message.
- **The page's own code**: `src/embed/page-store.ts` registers `automattic/help-center` on the page's `wp.data`, so code written for a Help Center that runs on the page keeps working. It has `setShowHelpCenter`, `setShowSupportDoc`, `isHelpCenterShown`, and `setNewMessagingChat`, which opens the chat without the page's message. Any other action is missing on purpose, so callers fall back as they do without a Help Center. `src/embed/deep-link.ts` reads `?help-center=` from the page's URL. The `*-embed` entry points must not import what registers the real store, such as `HelpIcon`: nothing on the page would answer it. Use `help-icon-image`.
- **Serving**: the page's HTML deploys with the bundles as `widgets.wp.com/help-center/index.html`, and WordPress.com serves it from its own host. The page has to run on the WordPress.com origin: that is where the session is, and a window there has first-party cookies. Its scripts and styles load from `widgets.wp.com`.
- **Not there yet**: the page uses the language of the WordPress.com account, not the site's. Where the window is used, nothing reopens by itself and the unread badge stays empty until the window is open. A page can't pass a message to the chat, so the Agents Manager's hand-off and `?help-center=happiness-engineer` open the chat without theirs.

## API Endpoints

### Dual-endpoint pattern

Data-fetching hooks use a dual-endpoint pattern controlled by `canAccessWpcomApis()`:

- **Calypso / Simple sites**: `canAccessWpcomApis()` returns `true` → calls go through `wpcomRequest` to the WPcom REST API.
- **Atomic sites**: `canAccessWpcomApis()` returns `false` → calls fall back to `apiFetch`, which hits WordPress REST API endpoints on the site itself (prefixed with `/help-center/`). These endpoints are registered by `jetpack-mu-plugin`.

### WPcom REST API endpoints (used in Calypso / Simple)

| Endpoint                                            | Method | Hook                            | Description                                    |
| --------------------------------------------------- | ------ | ------------------------------- | ---------------------------------------------- |
| `/wpcom/v2/help/ticket/new`                         | POST   | `use-submit-support-ticket`     | Submit a support ticket                        |
| `/wpcom/v2/help/forum/new`                          | POST   | `use-submit-forum-topic` (Odie) | Post a question to the public forums           |
| `/wpcom/v2/support-activity`                        | GET    | `use-support-activity`          | Fetch active support tickets (New, Open, Hold) |
| `/wpcom/v2/help/support-status`                     | GET    | `use-support-status`            | Support eligibility, availability, tier        |
| `/rest/v1.2/me/sites/?include_domain_only=true`     | GET    | `use-user-sites`                | List user sites                                |
| `/rest/v1.1/sites/{siteId}?force=wpcom`             | GET    | `use-wpcom-site`                | Single site details                            |
| `/wpcom/v2/imports/analyze-url`                     | GET    | `use-is-wporg-site`             | Detect WP.org vs WP.com site                   |
| `/wpcom/v2/sites/{siteId}/jetpack-search/ai/search` | GET    | `use-jetpack-search-ai`         | AI-powered help article search                 |
| `/wpcom/v2/help/search`                             | GET    | `use-help-search-query`         | Search help articles                           |
| `/wpcom/v2/help/article/rating`                     | POST   | `use-rate-article`              | Rate a help article                            |
| `/wpcom/v2/agency/help/zendesk/create-ticket`       | POST   | `use-submit-a4a-support-ticket` | A4A agency ticket                              |
| `/wpcom/v2/agency/help/pressable/support`           | POST   | `use-submit-a4a-support-ticket` | Pressable agency support                       |

### apiFetch fallback endpoints (used on Atomic sites)

When `canAccessWpcomApis()` is `false` (Atomic sites), these hooks fall back to `apiFetch` with the following paths:

| Fallback path                           | Corresponding WPcom endpoint                        |
| --------------------------------------- | --------------------------------------------------- |
| `/help-center/ticket/new`               | `/wpcom/v2/help/ticket/new`                         |
| `/help-center/forum/new`                | `/wpcom/v2/help/forum/new`                          |
| `/help-center/support-activity`         | `/wpcom/v2/support-activity`                        |
| `/help-center/support-status`           | `/wpcom/v2/help/support-status`                     |
| `/help-center/jetpack-search/ai/search` | `/wpcom/v2/sites/{siteId}/jetpack-search/ai/search` |
| `/help-center/search`                   | `/wpcom/v2/help/search`                             |
| `/help-center/article-rating`           | `/wpcom/v2/help/article/rating`                     |

### External service integrations

| Service        | Package                      | Purpose                                               |
| -------------- | ---------------------------- | ----------------------------------------------------- |
| Zendesk Smooch | `@automattic/zendesk-client` | Live chat messaging (init, auth, conversations)       |
| Odie AI Chat   | `@automattic/odie-client`    | AI-powered chat support, conversations, unread counts |

## Common Pitfalls

- **Two deployment targets**: Changes must work in both Calypso (SPA) and Simple/Atomic (via `widgets.wp.com`). Always test both. You only need to sandbox `widgets.wp.com` — the sites themselves don't need sandboxing.
- **Multiple entry points**: `apps/help-center/` has 8 webpack entry points for different contexts (Gutenberg, wp-admin, disconnected, etc.). A change may behave differently across entry points.
- **asset.json sync limitation**: If you add or remove `@wordpress/*` dependencies, the `.asset.json` files won't sync to the sandbox because Jetpack fetches them from production. You must deploy for dependency changes to take effect on Atomic.
- **Disconnected variants**: Some entry points have "disconnected" versions (e.g., `help-center-gutenberg-disconnected.js`) that show a minimal UI. Make sure changes don't break these variants.
- **API changes require backend work**: The API endpoints listed above are not defined in this repo. The frontend only sends search queries and renders whatever the API returns. If a change requires new endpoints or different API behavior, see the Backend section above.
