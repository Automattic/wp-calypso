# Claim preview

Opens, and then keeps, a preview site made for someone who wasn't signed in. Everything that makes one (the web, the API for agents, MCP) gives the person the same link: `/setup/claim-preview?site=<blog_id>#claim=<claim_secret>`.

1. **With `#claim=`** (`open`, no login): WordPress.com saves the secret in an HttpOnly cookie, and the person goes to their site. Nothing is claimed yet.
2. **Without it** (`claim`, login required): where the "Keep this site" button on the preview leads. WordPress.com reads the secret from the cookie, the site moves to the person's account, and they go to its launch flow.

The secret is in the fragment so that it never reaches a server's logs. That is also why this can't be a server redirect.

## Testing instructions

1. Make an anonymous preview and open its claim link in a logged-out browser. Verify: "Opening your site…", then the preview, with no login and no secret in the address.
2. Click "Keep this site" and sign up. Verify: "Adding the site to your account…", then the launch flow for that site.
3. Open the claim link again. Verify: "This link can't be used".

## Owned by

@sejas
