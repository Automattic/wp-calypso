# try-theme flow

"Try this theme" from the theme showcase: makes a new preview site with a WordPress.com theme
active, so the visitor can look around a site of their own on the theme before buying anything.

```
/setup/try-theme?theme=<slug>[&style_variation=<slug>]
```

```mermaid
flowchart TB
  A0{"Signed in?"}
  A0 -- no --> A1["Stepper's account step: sign up or log in"] --> A2
  A0 -- yes --> A2["building: /sites/new preview, wait for it and the theme"] --> A3["The preview's dashboard Overview"]
  A2 -- "Limit, or can't be made" --> A4["Explains it: your sites, try again, or signup with the theme"]
```

## Entry points

Every way into a new site with a WordPress.com theme (a `pub/` or `premium/` stylesheet, in the free, personal or premium tier; `canTryTheme()`) leads here, signed in or not:

- The Activate picker's **Create a new site** on the theme page.
- **Get started** on the theme page and the showcase (`signup` in `client/my-sites/themes/theme-options.js`, through `getTryThemeUrl()`), for visitors who are signed out or have no site.
- The badge on the theme's demo site (`<theme>demo.wordpress.com`, in WordPress.com's `theme-demo-sites-display.php`).

Partner, community, WooCommerce and Sensei themes, and retired ones, keep `/start/with-theme`.

## Steps

| Step       | Screen                                                         |
| ---------- | -------------------------------------------------------------- |
| `building` | Loading while the preview is made; then its dashboard Overview |

The step requires a signed-in user (`stepsWithRequiredLogin()`, with `__experimentalUseBuiltinAuth`), so
a visitor who isn't signed in goes through Stepper's account step first and comes back with the same
query.

A blank site in the `preview` WoW funnel with `wow_funnel_args.themes` set to the
theme's stylesheet (`pub/<slug>` or `premium/<slug>`) and `wow_funnel_args.style_variation` to
the variation's slug (left out for `default`), made through `/sites/new` from the fleet
(`fromWfm`). The step waits on it with `waitForWowFunnelReady()`, then for the theme in
`wow-funnel/pending`, and remembers it for the tab, so a reload waits on the same site.

When the server refuses: the preview limit (one site before the email is confirmed, ten after)
and the rate limit are explained; anything else offers today's way to start a site with the theme,
`/start/with-theme`.
