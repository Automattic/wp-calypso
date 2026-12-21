# Launch Site Flow

The Stepper replacement for `/start/launch-site`. It takes the owner of a private or coming-soon site through picking a domain and a plan, launches the site, and sends them to checkout when they picked something to buy.

## Flow steps

1. **Domains** (`domains`) – search for a domain, or skip.
2. **Use my domain** (`use-my-domain`) – connect or transfer a domain the user already owns.
3. **Plans** (`plans`) – the launch plans grid: "Keep this plan" or pick a paid plan. A custom domain stays allowed on the free plan.
4. **Confirm** (`site-launch`) – only when the domain and plans steps are both dropped: asks the user to confirm the launch, since it makes the site public. It launches without asking when its URL carries a `launch_intent` token this tab stored, as the pre-launch modal does once the user confirms there.
5. **Launch** (`processing`) – launches the site; a failure goes to the `error` step. Opened without a launch queued, as on a refresh, it goes back to the first step rather than launching.

`initialize` drops the steps legacy signup would auto-skip, and records `calypso_signup_actions_exclude_step` for each of them:

- **Domains** and **use my domain** are dropped when the site already has a custom domain.
- **Plans** is dropped when the site has a paid plan. A free trial still counts as free, so trial sites can buy the underlying plan.

Logged-out users log in first; the steps are then worked out for their site.

## Preview sites

A preview site nobody has bought is launched by buying a plan: WordPress.com refuses to launch it unpaid (`preview_site_unpaid`), so the launch step takes that refusal as its cue to go on to checkout, where buying the plan launches the site. With Free picked, the refusal brings back the plans step with `hide_free_plan=1`, however the user arrived. The badge on the preview links here with `hide_free_plan=1` and `checkout_source`. The flow doesn't look up whether a site is a preview to decide how it launches; it goes by its URL and that refusal.

The plans step does look the site up in the user's preview sites (`/wow-funnel/pending`). For a preview, it offers only the plans that can launch it: the `plans-ai-assembler-paid-only` intent leaves out Free and Enterprise, and the heading asks for a plan to take the preview live. There is no **Skip**: Back leaves the flow without launching.

## Query parameters

- `siteSlug` – **Required.** The site to launch. Without it, or for a site that can't be found, the user goes to `/sites`.
- `back_to` – Where Back returns to. Also where the user lands after launch, when there is no `redirect_to`.
- `redirect_to` – Where the user lands after launch (and after checkout).

  `back_to` and `redirect_to` are only followed when they are a relative path, a URL on one of the dashboards, or a URL on the site being launched (such as the wp-admin screen the launch started from); anything else is ignored.

- `ref` – Passed on to checkout. `wp-admin` (or `wp-admin/…`) lands the user on that wp-admin screen after launch, ahead of `back_to`.
- `coupon` – Applied at checkout. During the Black Friday 2026 sale, a link with `hide_free_plan=1` and no coupon gets the sale coupon.
- `hide_free_plan` – `1` offers only paid plans.
- `checkout_source` – Set as the `source` of every item the flow adds to the cart, which checkout records on the purchase. The checkout URL names no products, so checkout wouldn't read a `source` from it.
- `dashboard` – Passed on to checkout when it is `a4a` or `dotcom`.
- `new` – The site's title, which the Dashboard passes. The domain search starts from it, or from the title the flow reads itself when it's missing. Coming back to the step, such as on Back from the plans, keeps the user's last search. The title goes to the search without its dots when it has a space, and the search starts from the site's address instead when the title is empty, a default such as "My Site", or has no Latin letters or digits.
- `launch_intent` – A one-time token from the pre-launch modal that lets the confirm step launch without asking again. It works once, in the tab that stored it.

## After launch

The site is launched **before** checkout, as in legacy `/start/launch-site`. Then:

- **Nothing to buy** – the user goes straight to the destination: `redirect_to`, else the wp-admin screen `ref` names, else `back_to`, else My Home, with the launch celebration on.
- **A domain or plan picked** – they go into the cart (domains get privacy protection where it's supported), and the user goes to checkout. Checkout returns them to the same destination, and skipping checkout still celebrates the launch.

## Testing instructions

1. Create a private site on a free plan without a custom domain.
2. Go to `/setup/launch-site?siteSlug=<site>`.
3. Pick a domain and a paid plan; the site launches and you land in checkout with both in the cart.
4. Repeat with a new site, skipping the domain and keeping the free plan; the site launches and you land on My Home.
5. Open the flow for an unpaid preview site, e.g. from `/setup/static-site-import-preview`. The plans step offers only paid plans, with no Free link, Enterprise or **Skip**.
6. Open the flow for a site that isn't a preview; the plans step offers Free as a link under the heading, and Enterprise.
7. Open the flow for an unlaunched site with a paid plan and a custom domain; it asks to launch the site and sends no launch request until you click **Launch site**.
8. Launch that kind of site from the Launch task on My Home and confirm in the modal; the flow launches it without asking again.
