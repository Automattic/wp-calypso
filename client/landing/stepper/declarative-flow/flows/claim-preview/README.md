# Claim preview

Opens, and then keeps, a preview site that an app (the WordPress.com MCP server or a landing page) made for someone who wasn't signed in.

There is one link to give the person: `/setup/claim-preview?site=<blog_id>#claim=<claim_secret>`.

1. **With `#claim=`** (the `open` step, no login). The flow moves the secret from the fragment into the tab's session storage and strips it from the address. The step posts it to `POST /wpcom/v2/wow-funnel/preview-sites/<blog_id>/open`, which saves it in an HttpOnly cookie, and sends the person to their site. Nothing is claimed yet. If the browser refuses the cookie, the step offers "Keep this site" itself, with the secret still in the tab.
2. **Without it** (the `claim` step, login required). This is where the "Keep this site" button on the preview's badge, and the web create flow, send people. After they sign up or log in, the step posts to `POST /wpcom/v2/wow-funnel/preview-sites/<blog_id>/claim-session`, and WordPress.com reads the secret from the cookie. The site moves to their account, still private, and they land on the launch flow's plans.

## Testing instructions

This needs a sandbox with the `open` and `claim-session` routes, and a preview made by an app whose policy sets `session_claim`.

1. Make a preview with the app and note its blog ID and claim secret.
2. In a logged-out browser, open `/setup/claim-preview?site=<blog_id>#claim=<claim_secret>`.
3. Verify: a moment of "Opening your site…", then the preview itself, with no login and no secret in its address.
4. Click "Keep this site" on the badge. Verify: you land on the `/start` sign-up page.
5. Sign up with a new email.
6. Verify: a moment of "Adding the site to your account…", then the launch flow for that site, with the notice "… is now in your account. It stays private until you launch." On the plans step, the skip button reads "I'll launch later".
7. Open the same claim link again. Verify: "This link can't be used".
8. Open `/setup/claim-preview?site=<blog_id>` in a different browser while signed in. Verify: "Open your link again".
9. Repeat steps 1 and 2 with cookies blocked for `public-api.wordpress.com`. Verify: "Your site is ready", with a "Keep this site" button that claims it.

## Owned by

@draganescu

## Context

Preview sites without an account (W3).
