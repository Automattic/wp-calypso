# Claim preview

Moves a preview site made without an account to the account of the person who signs in.

The preview's "Keep this site" button leads here: `/setup/claim-preview?site=<blog_id>`. The claim secret isn't in the address. The person got it in an HttpOnly cookie when they opened their claim link, a WordPress.com API address that sets the cookie and redirects to the preview. The claim request sends the cookie, so this flow never sees the secret.

## Testing instructions

1. Make an anonymous preview and open its claim link in a logged-out browser. Verify: the preview opens.
2. Click "Keep this site" and sign up. Verify: "Adding the site to your account…", then the launch flow for that site.
3. Open `/setup/claim-preview?site=<blog_id>` in a browser that never opened the claim link, and log in. Verify: "This site can't be kept".

## Owned by

@sejas
