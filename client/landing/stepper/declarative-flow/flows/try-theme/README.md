# try-theme flow

"Try this theme" from the theme showcase: makes a new preview site with a WordPress.com theme
active, so the visitor can look around a site of their own on the theme before buying anything.

```
/setup/try-theme?theme=<slug>[&style_variation=<slug>]
```

```mermaid
flowchart TB
  A0{"Signed in?"}
  A0 -- yes --> A2["building: /sites/new preview, wait for it and the theme"] --> A3["The preview's dashboard Overview"]
  A0 -- no --> B1["building: anonymous preview with the theme"] --> B2["The preview, framed: Keep this site"] --> B3["/setup/claim-preview: sign up or log in, claim, launch"]
  A2 -- "Limit, or can't be made" --> A4["Explains it: your sites, try again, or signup with the theme"]
  B1 -- "Rate limit, or can't be made" --> A4
```

## Steps

| Step       | Screen                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `building` | Loading while the preview is made; then its dashboard Overview (signed in) or the framed preview (not) |

**Signed in.** A blank site in the `preview` WoW funnel with `wow_funnel_args.themes` set to the
theme's stylesheet (`pub/<slug>` or `premium/<slug>`) and `wow_funnel_args.style_variation` to
the variation's slug (left out for `default`), made through `/sites/new` from the fleet
(`fromWfm`). The step waits on it with `waitForWowFunnelReady()`, then for the theme in
`wow-funnel/pending`, and remembers it for the tab, so a reload waits on the same site.

**Not signed in.** `POST wpcom/v2/wow-funnel/preview-sites/anonymous` with
`{ themes: [stylesheet], style_variation, entry: 'theme-showcase', anon_id }`. The preview is held by
WordPress.com's landing-page app; the claim secret comes back only as an HttpOnly cookie. The step
frames `preview_url` (after a short wait for the theme to go on) under "Preview · not saved", and
"Keep this site" opens `claim_url`, `/setup/claim-preview?site=<id>`. A reload shows the same
preview.

When the server refuses: the preview limit (one site before the email is confirmed, ten after)
and the rate limit are explained; anything else, including no anonymous previews on this host
yet, offers today's way to start a site with the theme, `/start/with-theme`.
