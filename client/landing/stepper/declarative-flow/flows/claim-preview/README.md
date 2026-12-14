# Claim preview

Keeps a preview site that an app (the WordPress.com MCP server or a landing page) made for someone who wasn't signed in. They open the claim link, sign up or log in, and the site moves to their account, still private, then they land on the launch flow's plans.

The claim link is `/setup/claim-preview?site=<blog_id>#claim=<claim_secret>`. The flow moves the secret from the fragment into the tab's session storage before the login check, and strips it from the address. After sign-in, the claim step posts it to `POST /wpcom/v2/wow-funnel/preview-sites/<blog_id>/claim-session`. A link without `#claim=`, as made by the web create flow, sends no secret: WordPress.com reads the one it saved in a cookie for that blog ID when this browser made the preview. There is no confirm step.

## Testing instructions

The claim needs a sandbox with the `claim-session` route and a preview made by an app whose policy sets `session_claim`.

1. Make a preview with the app and note its blog ID and claim secret.
2. In a logged-out browser, open `/setup/claim-preview?site=<blog_id>#claim=<claim_secret>`.
3. Verify: the address no longer shows `#claim=…`, and you land on the `/start` sign-up page.
4. Sign up with a new email.
5. Verify: a moment of "Adding the site to your account…", then the launch flow for that site, with the notice "… is now in your account. It stays private until you launch." On the plans step, the skip button reads "I'll launch later".
6. Open the same claim link again. Verify: "This link can't be used".
7. Open `/setup/claim-preview?site=<blog_id>` in a different browser while signed in. Verify: "Open your link again".

## Owned by

@draganescu

## Context

Preview sites without an account (W3).
