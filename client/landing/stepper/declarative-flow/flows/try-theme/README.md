# try-theme flow

"Try this theme" from the theme showcase: makes a new preview site with a WordPress.com theme
active, so the visitor can look around a site of their own on the theme before buying anything.

```
/setup/try-theme?theme=<slug>[&style_variation=<slug>][&require_account=1]
```

```mermaid
flowchart TB
  A0{"Signed in?"}
  A0 -- no --> B0["building: wow-funnel/preview-sites/anonymous preview"] --> B1["Wait for the theme in wow-funnel/pending?blog_id=<id>"] --> B2["The preview, through its share link"]
  B0 -- "Closed, 429 or 503" --> A1["require_account=1: Stepper's account step, sign up or log in"] --> A2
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

Signed out, the step makes a preview without an account (`POST wow-funnel/preview-sites/anonymous`),
which sets its claim cookie, then waits for the theme in `GET wow-funnel/pending?blog_id=<id>` and
opens the preview through its share link, which shows a badge leading to checkout. A timeout or a
401/403 opens it too, before the theme is on (the claim link while the preview is set up). On a 404
`rest_no_route`, 429 or 503 from the create it reloads with `require_account=1`, which signs the
visitor in first. A reload resumes the same preview.

A blank site in the `preview` WoW funnel with `wow_funnel_args.themes` set to the
theme's stylesheet (`pub/<slug>` or `premium/<slug>`) and `wow_funnel_args.style_variation` to
the variation's slug (left out for `default`), made through `/sites/new` from the fleet
(`fromWfm`). The step waits on it with `waitForWowFunnelReady()`, then for the theme in
`wow-funnel/pending`, and remembers it for the tab, so a reload waits on the same site.

When the server refuses: the preview limit (one site before the email is confirmed, ten after)
and the rate limit are explained; anything else offers today's way to start a site with the theme,
`/start/with-theme`.
