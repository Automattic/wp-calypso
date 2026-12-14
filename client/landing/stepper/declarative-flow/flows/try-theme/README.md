# try-theme flow

"Try this theme" from the theme showcase: makes a new preview site with a WordPress.com theme
active, and opens its Site Editor, so the visitor can look around a site of their own on the theme
before buying anything. Behind `themes/try-this-theme`, while it is an experiment.

```
/setup/try-theme?theme=<slug>[&style_variation=<slug>]
```

```mermaid
flowchart TB
  A1["Signup or login (in the flow)"] --> A2["building: make the preview, wait on it"] --> A3["The preview's Site Editor"]
  A2 -- "Limit, or can't be made" --> A4["Explains it: your sites, try again, or signup with the theme"]
```

## Steps

| Step       | Screen                                                                    |
| ---------- | ------------------------------------------------------------------------- |
| `user`     | Signup or login, skipped for a logged-in user; the theme stays on the URL |
| `building` | Loading screen while the preview is made, then its Site Editor            |

The preview is a blank site in the `preview` WoW funnel with `theme` (and `style_variation`) funnel
args, made through `/sites/new` from the fleet (`fromWfm`). The step waits on it with
`waitForWowFunnelReady()` and remembers it for the tab, so a reload waits on the same site.

When the server refuses: the preview limit (one site before the email is confirmed, ten after)
and the rate limit are explained; anything else offers today's way to start a site with the theme,
`/start/with-theme`.
