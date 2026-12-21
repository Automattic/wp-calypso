# Jetpack Connect

The user-facing flows that connect a self-hosted WordPress site to WordPress.com via the Jetpack Connection package (authorize, login, signup, install, SSO). Most surfaces here render under `/jetpack/connect/*` and are entered from a redirect emitted by the Jetpack plugin running on a remote site.

## Sub-area guides

- **`connection-content/`** — Plugin-aware copy, logo, subtitle, and feature-card system that powers the unified `from=jetpack-connector` flow. See [`connection-content/README.md`](./connection-content/README.md) for the step-by-step on registering a new plugin (slug → family → cards → subtitles).

## Flow routing

The authorize page (`authorize.jsx`) chooses its visual treatment from the `from` query parameter on the URL. The high-level branches:

- `from=jetpack-connector` — the Connectors card, the first entry point on the unified flow (`isUnifiedFlow()` in [`entry-points.ts`](./entry-points.ts); the `renderContent()` unified branch). Plugin-aware via `connection-content/`. The unified flow is the only one that supports secondary connections (see signal table below).
- Standard entry-point names (`^[a-z][a-z0-9]*(_[a-z0-9]+)+$`, at most 64 characters, e.g. `jetpack_premium_analytics_onboarding`) — the unified flow, like `jetpack-connector`. After approving, they go straight back to `redirect_after_auth`: no plans page, no `from` appended. Legacy values all contain a hyphen, so they never match.
- `from=jetpack-onboarding` — My Jetpack's onboarding takeover, on the unified flow. Matched exactly, so variants and typos don't inherit it. After approving, it returns to `redirect_after_auth` with `from=jetpack-onboarding` appended, which starts My Jetpack's onboarding tour. New onboarding screens, such as the setup wizard, should use a standard name instead.
- `from=sso` — Jetpack SSO's connect step, on the unified flow and kept for shipped Jetpack versions. It shows the Approve screen like any other entry point: logging in with SSO is not consent to connect. After approving, the user returns to the site (`redirect_after_auth`, or wp-admin when it is missing or relative).
- `from=my-jetpack`, `from=connect-after-checkout` — legacy My Jetpack connect/reconnect surfaces.
- `from=woocommerce-core-profiler`, `from=woocommerce-onboarding`, `from=woocommerce-services-auto-authorize`, `from=woocommerce-setup-wizard`, plus any `wooDnaConfig().isWooDnaFlow()` match — Woo JPC / Woo DNA flows. These values only change copy and redirects: none of them skips the Approve screen.
- Per-plugin redirects (`jetpack-boost*`, `jetpack-backup*`, `jetpack-search*`, `jetpack-social*`, `jetpack-videopress*`, `blaze-ads*`, `automattic-for-agencies-client*`, `jpo*`, `connection-ui*`, `jetpack-partner-coupon*`, `wpcom-migration*`) — handled with dedicated `isFrom…()` helpers in `authorize.jsx`; most are pass-through redirects to wp-admin after authorize.
- Anything else — default Calypso authorize card (`jetpack-connect__logged-in-card`).

When adding a new entry point, give it a standard name: it gets the unified screen with no Calypso change. Add the plugin to `connection-content/` if it's new. Don't create a new `isFrom…()` branch.

## Skipping the Approve screen

`shouldAutoAuthorize()` authorizes on mount, without showing Approve, in one case only: the `__Host-jetpack_connect_auth_approved` cookie (`jetpack_connect_auth_approved` on plain-http dev servers; `persistAuthApproval()` in [`persistence-utils.js`](./persistence-utils.js)), matched on `client_id`, `state` (the site's local user) and the WordPress.com username. It lasts 10 minutes and is written only when the user clicks Approve, re-issues an expired secret, or creates an account on the Jetpack signup page. It's cleared when authorization succeeds.

When the site user's email (`authQuery.userEmail`) differs from the WordPress.com account's, compared trimmed and case-insensitively, or the WordPress.com email is unverified, the Approve screen shows both emails in a warning (`account-confirmation.tsx`), and Approve stays disabled until the user ticks a confirmation. Approve uses `aria-disabled`, not `disabled`, so keyboard users can still focus it; it and the checkbox point `aria-describedby` at the warning. Anyone can create an account with an email they don't own, so a match only counts when verified (except on the Jetpack signup page, below). The warning mentions managing the site and installing plugins only for administrator connections (`isAdminConnection()`); for other roles it only mentions logging in. Without `userEmail`, only an unverified account warns. The check is in `account-email-check.ts`; Tracks records `emails_match` (`null` without `userEmail`) and `email_verified`. Auto-approval doesn't show it, so the Jetpack signup flow still connects without a second click. `userEmail` comes from the URL, so a matching value only hides the warning: Approve still shows. A link can't change it on its own, because the rest of the authorize URL needs the site's per-user `secret`.

The `/jetpack-blogs/%d/authorize` request sends `account_confirmed: true` only when the user ticked that confirmation, or the approval cookie carries it (`persistAuthApproval( …, true )`): the Jetpack signup page writes it that way for an account it just created with the site user's email. This is the one exception to "a match only counts when verified": that account is always unverified, and WordPress.com accepts the flag whatever needed confirming, so the cookie confirms the unverified email too. It's no weaker than the tick: whoever reaches the signup page holds the site's per-user `secret`, and they just created the account with that email themselves. A social signup that logs in to an existing account, or a different email, is not a confirmation. Never send it just because Approve was clicked: WordPress.com makes its own email check when it issues the site's token, and the flag is what lets a confirmed connection through. WordPress.com ties the confirmation to the authorization code, so the cookie only spares the user from ticking again.

Woo flows sign up on `/start/account` instead of the Jetpack signup page, so they don't record an approval: after signing up, the user sees Approve once. Connections started from Calypso's site search (`jetpack_connect_session_url`) also show Approve; that cookie only shapes the redirects after connecting.

Woo DNA hides the WordPress.com account only while auto-authorizing or once connected. Any screen that asks the user to approve shows the account, since `woodna_service_name` comes from the URL.

The `__Host-` prefix stops other `*.wordpress.com` hosts from planting an approval: browsers refuse a `__Host-` cookie that sets a Domain. Don't drop the prefix or add a `domain` option. The cookie is `SameSite=Lax`: only Calypso's JavaScript reads it, and some browsers hide `Strict` cookies from `document.cookie` after the cross-site redirect back from the site.

Never let a URL value (`from`, `auth_approved`, or anything else a link can set) skip Approve: a crafted link could then connect an account the user never saw. Approving one thing doesn't approve another either: an SSO login is not consent to connect. `auth_approved` is still accepted by `schema.js` so URLs from older Jetpack and Woo versions validate, but `authQueryTransformer()` drops it: don't add it back to `authQuery`.

## Authorize-page signals

Two URL signals shape the authorize page's behavior. Keep them straight when editing `authorize.jsx`, `utils.js`, or `schema.js`:

| Signal                  | Emitted by                                                      | Calypso prop                  | Meaning                                                                               | Consumers                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------- | --------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `already_authorized=1`  | `Webhooks::handle_connect_url_redirect()` in the Jetpack plugin | `authQuery.alreadyAuthorized` | The current WP user is already linked to a wpcom account (re-entry path).             | `renderNotices()` blocking `ALREADY_CONNECTED_BY_OTHER_USER` notice, `handleSubmit()` "go back" branch, `getButtonText()` "Go back to your site" label, `getScreenReaderAuthMessage()` early-return that intentionally suppresses SR status text in this branch (paired with the button label), `UNSAFE_componentWillReceiveProps()` auto-redirect for users already on the sites list. |
| `has_connected_owner=1` | `Manager::get_authorization_url()` in the Jetpack plugin        | `authQuery.hasConnectedOwner` | The site has any connection owner (the viewing WP user may or may not be that owner). | `isSecondaryConnection()` gate that flips the connector branch into secondary content (`getSecondaryAuthCopy()`, `getSecondaryAdminFeatureCards()`).                                                                                                                                                                                                                                    |

The two signals are independent — both can be set on the same URL, neither implies the other. Don't add `has_connected_owner` to non-connector gates and don't extend `already_authorized`'s reach across branches; we untangled exactly that overload, see PR #110763 / jetpack#48904.

## Commands

```bash
yarn test-client client/jetpack-connect           # Run jetpack-connect tests
yarn test-client client/jetpack-connect/test/authorize.js
yarn test-client client/jetpack-connect/connection-content/test/
yarn eslint client/jetpack-connect/<file>
```

## Conventions

Inherits everything from [`client/AGENTS.md`](../AGENTS.md). Worth restating for this directory:

- `authorize.jsx` is the existing legacy class component (`UNSAFE_componentWillMount` / `UNSAFE_componentWillReceiveProps`). When editing, preserve the `connect()` HOC + `localize()` wrapping and the `authQueryPropTypes` shape. New components added under this tree should still be TypeScript functional components.
- Authorize-query parsing is centralized: `authQueryTransformer()` in [`utils.js`](./utils.js) is the only place that turns raw query strings into `authQuery` props, and [`schema.js`](./schema.js) gates which params are accepted. Add new params in both.
- The plugin-aware copy / card / logo system has its own walkthrough — see [`connection-content/README.md`](./connection-content/README.md) before touching `connection-content/*.ts` or `feature-cards.tsx`.
- Tracks events use the `calypso_jpc_*` prefix.
