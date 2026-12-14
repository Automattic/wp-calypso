# preview-site flow

A prompt box that makes a preview site for someone with no WordPress.com account, or who isn’t
signed in, then shows the preview with a way to keep it. Keeping it opens the preview’s claim link,
where the `claim-preview` flow signs them up or logs them in and moves the site into their account.

```mermaid
flowchart LR
  A["describe: prompt box"] -- "Build my site" --> B["preview: the preview, not saved"]
  B -- "Keep this site" --> C["/setup/claim-preview (claim link)"]
  B -- "Reloaded, preview forgotten" --> A
```

## Steps

| Step       | Screen                                                                                    |
| ---------- | ----------------------------------------------------------------------------------------- |
| `describe` | “Describe your site. See it built.”, a prompt box, starters, and “Copy prompt”            |
| `preview`  | The preview in a browser frame, “Preview · not saved”, its removal date, “Keep this site” |

Neither step needs an account. **Build my site** posts the prompt to
`POST /wpcom/v2/wow-funnel/preview-sites/anonymous`, which makes a blank preview held by the landing
page app’s machine owner, titled from the prompt, and rate limited by IP address. Its reply carries
the share link (`preview_url`), the removal date (`expires_at`) and the claim link (`claim_url`).

The reply holds no claim secret: the create response sets it in an HttpOnly cookie,
`wpcom_preview_claim_<blog_id>`, that the claim request reads. The preview is kept in this tab’s
session storage, so a reload still shows it. A claim link on wordpress.com opens as a path on the
current host, so a local or Calypso Live build claims through its own `/setup/claim-preview`, in the
same browser that holds the cookie.

**Copy prompt** shows only when `GET /wpcom/v2/wow-funnel/preview-sites/anonymous/agent-prompt`
returns a prompt: the one a person pastes into their own AI assistant to make a preview through
the anonymous MCP endpoint.

## Feature flag

`onboarding/anonymous-preview`, on in development and on Calypso Live. With it off, the flow isn’t
registered.

## Testing instructions

1. Use a sandbox with the anonymous create endpoint and the landing page app’s machine owner set
   up. Sign out of WordPress.com.
2. Open `/setup/preview-site`. Pick a starter, or type a prompt, and select **Build my site**.
3. Confirm the preview step shows the blank site in a frame, “Preview · not saved”, and the date
   it will be taken down.
4. Reload the preview step. Confirm it still shows the same preview.
5. Select **Keep this site**. Confirm it opens `/setup/claim-preview?site=<id>` on the same host.
6. Build more previews than the hourly limit for your IP address. Confirm the prompt box says so.

## Owned by

@draganescu (to confirm before this leaves its feature flag)

## Context

Preview sites without an account, work stream W2.
