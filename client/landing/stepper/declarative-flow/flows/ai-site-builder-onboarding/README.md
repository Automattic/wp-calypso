# ai-site-builder-onboarding flow

Paid-only onboarding for the AI Site Builder (Big Sky). Replaces the free-trial
`ai-site-builder` entry funnel: account → domain → paid plan → checkout → Site Spec.

## Testing instructions

1. Go to `/setup/ai-site-builder-onboarding` while logged out and create an account or log in.
2. Choose a domain.
3. Confirm the plan picker shows only Personal, Premium, Business, and Commerce — no Free, no Enterprise.
4. Complete checkout.
5. Confirm that buying Personal, Premium, Business, or Commerce lands checkout on the build-wow
   site spec (`/setup/ai-site-builder-spec/site-spec?build_wow=1`). For Personal, Premium, and
   Business it is the same destination as the post-checkout "Create a custom design" card.
6. Confirm `source`, `ref`, and a `?prompt=` query param passed at entry are carried over to the
   build-wow site spec.
7. With the `site-spec` feature disabled, confirm checkout lands in the legacy Big Sky Site Spec
   editor (`site-editor.php?canvas=edit&ai-step=spec`) instead. On a development, staging, or
   calypso.live build, set a `flags=-site-spec` cookie rather than the `?flags=` query argument:
   the destination is chosen when you submit checkout, and flags only apply per full page load, so
   a query argument set at step 1 is gone by then and the run silently passes through build-wow.
   Commerce does not wait for its Atomic transfer on this path, so test it with another plan.

## Preview builds (`site-spec/preview-build`)

With this flag on, the flow skips domain, plan and checkout. It sends the user straight to the
build-wow site spec with no site. Confirming the spec creates a preview site and builds it there.
The build ends on the preview's share link. The preview's badge leads to the launch flow, where the
user picks a domain and a plan and pays to keep the site.

The flag is off in production. There, only an Automattician takes this path: the flow checks that
a logged-in visitor is an Automattician and sends everyone else to the paid funnel. A logged-out
Automattician starts in the paid funnel, so log in first, or use the "Log in" link on its account
step, which reloads the flow. Each preview build request also asks the server to let an
Automattician on the proxy through until its switch is set.

1. With AutoProxxy on and logged in as an Automattician, open
   `/setup/ai-site-builder-onboarding?prompt=a+bakery`.
2. Confirm the page goes to `/setup/ai-site-builder-spec/site-spec?build_wow=1` with the prompt and
   no `siteSlug`.
3. Finish the interview and confirm. The build progress screen shows, and the share link opens when
   the build is live.
4. On the preview, the badge's launch button opens `/setup/launch-site` with the free plan hidden.
   Do not buy.
5. Logged in as a user who is not an Automattician, open the same URL and confirm it starts at the
   domain step.

Until the server switch `big_sky_preview_build_enabled` is set, the preview build route works only
for Automatticians on the proxy. Without AutoProxxy, step 3 ends on the error screen.

## Owned by

DOTPROD team

## Context

DOTPROD-110
