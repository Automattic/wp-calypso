# Checkout redesign

Two redesigned arms of checkout, built on today's checkout components rather than replacing them:

- `faster_to_pay` (Variant 1)
- `price_clarity` (Variant 2)

Control is unchanged. Everything specific to the redesign is in this folder, so `grep -ri "checkout[-_]redesign"` finds all of it.

## Turning it on

- The flag `checkout/redesign-2026` is on in development and wpcalypso only; it's off in production, stage, horizon and test.
- With the flag on in production, eligible shoppers are assigned to `control`, `faster_to_pay` (Variant 1) or `price_clarity` (Variant 2) by the ExPlat experiment `calypso_checkout_redesign_202612` (`use-checkout-redesign-variant.ts`). **That name is a placeholder: it must match the experiment created in ExPlat, variation names included, before the flag turns on.**
- To preview an arm outside production, add `?checkout_redesign=v1`, `v2` or `control` (on calypso.live, also `?flags=checkout/redesign-2026`). A preview never asks ExPlat, so it never counts in the experiment; in production it's ignored.
- To preview gifts and renewals in an arm (they stay on control for live traffic), add `?checkout_redesign_qa=1` beside a preview arm. It needs the flag `checkout/redesign-2026-qa`, on in development and wpcalypso only (on calypso.live, add it to `?flags=`).

### Assignment

In order, once the cart and the site have loaded: flag off, control (no request); not eligible, control (no request); a preview, that arm (no request); outside production, control (no request, so test environments never reach the readout); otherwise ExPlat is asked, and checkout holds its loading screen ("Loading checkout") until it answers. Its variation becomes the arm; anything else, a failed request or a timeout (ExPlat waits 5 or 10 seconds) included, is control. The arm is then kept for the rest of checkout.

ExPlat records exposure when the assignment is fetched, which happens once eligibility is known, a moment before checkout finishes loading. There's no separate exposure event: measuring how many shoppers leave between assignment and render would be its own analytics decision.

## Who gets it

Only WordPress.com checkout, in the classic layout and in onboarding's StepContainerV2 layout (`isEligibleForCheckoutRedesign`). Everyone else stays on control:

- Jetpack, Akismet, A4A and Passport checkouts, and siteless Marketplace checkout (a site's cart with a Marketplace product is eligible)
- Gravatar domains
- gifts
- renewals
- the `copy-site` and `onboarding-pm` flows
- the WordPress.com siteless types `unified`, `wpcom` and `studio`, including the logged-out plan checkout

Logged-out domain-only checkout (`/checkout/no-site?isDomainOnly=1`, siteless type `domainonly`) is in the test. With `checkout/single-page-signup-domains` on, most buyers from `/start/domain` go to [domain signup](#domain-signup-no-plan) instead, so they leave the test's audience.

`useCheckoutRedesignVariant` settles the arm once the cart has first loaded, and keeps it, so it can't change mid-checkout. Until the arm is settled (cart, site and any ExPlat request), checkout shows its loading screen.

## What's custom, and where it lives

| Piece         | File                                             | What it does                                                                                             |
| ------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Arm selection | `variant.ts`, `use-checkout-redesign-variant.ts` | Flag, query argument, eligibility, settling the arm                                                      |
| Class name    | `variant.ts` (`getCheckoutRedesignClassName`)    | `checkout-redesign is-<arm>` on the wrapper; control gets nothing                                        |
| Theme         | `checkout-redesign-theme.ts`                     | Overrides what `checkoutTheme` controls: the discount colour, and the font inside the Stripe card fields |
| Stylesheet    | `style.scss`                                     | Restyles today's components by their class names, scoped to `.checkout-wrapper.checkout-redesign`        |
| Ideas         | `variant.ts` (`getCheckoutRedesignIdeas`)        | What each arm changes in behaviour; control turns nothing on                                             |
| Decline       | `payment-error-recovery.tsx`                     | A failed payment said in the payment step, with buttons for the other ways to pay                        |
| Cart cards    | `cart-cards/`                                    | The cart as cards in the summary: plan with its terms, domains with their length, everything else        |

## Variant 1, Faster to pay

Each idea is a field in `getCheckoutRedesignIdeas`, so it can be switched off on its own.

- **One page (`isOnePage`).** Contact details and payment are open together, and there's no Continue. Pay checks the open contact step first, the way Continue does, then pays. This uses the `isOnePage` option on `CheckoutStepGroup` in `composite-checkout`. Because the payment methods and totals show before Pay sends the details, the form's location goes to the cart as the shopper fills it in (`useCartLocationFromForm`; details the page puts in the form, from the IP address or the saved details, go through the contact step as before): a new country straight away, so the cart's country-specific methods and the Ebanx card fields follow it, and the whole address once it's complete, so the total includes tax. An incomplete address, or one the cart already has, is never sent, as tax is worked out by an outside service. Until the tax comes from the address in the form, the summary says "To be calculated" and Pay leaves out the amount (`useIsTaxPending`). Pay still sends the details itself, with a new VAT ID checked first; if that changes the total, Pay stops and says so (`TotalChangedNotice`) rather than charging an amount the shopper hasn't seen. Card, PayPal and the wallets stay first; a country's own methods fade in or out after them.
- **Cardholder name from the contact details (`shouldHideCardholderName`).** While the contact details give a first or last name, the new-card form has no name field and Pay sends that name, through the same card payment path as today. Without one (a billing-only cart has no name fields), the form asks for the cardholder name as today's does. The account's display name is never used: it can be a username. Ebanx (Brazil) keeps the field.
- **Wallets stay where production shows them**, among the payment methods; there's no express row above them (express checkout is a separate experiment). On one page, while Apple Pay, Google Pay, Stripe's wallet or PayPal's own button is chosen and the details aren't complete, Pay is "Continue" (`wallet-details-first.tsx`): those buttons open their sheet straight away with the total as it stands, so the details (and tax) come first, as checkout's steps order them.
- **Decline recovery (`hasPaymentErrorRecovery`).** A failed payment is explained in the payment step instead of the notice at the top. The message offers the other available ways to pay, and it clears when the shopper pays again.
- **Cart cards (`hasCartCards`).** The cart moves into the summary as cards, and the order review leaves the main column. The summary keeps only its totals, and today's two-year offer moves into the plan card.
- **Coupon in the summary (`hasCouponInSummary`).** "Have a coupon?" under the totals opens one field with its × and Apply inside (`SummaryCoupon`). A code that doesn't apply stays in the field with a red edge and a line under it. An applied code shows in the totals as "Coupon: CODE", its percent off when every item it applies to gets the same share, an × to remove it and the amount taken off; the subtotal above it is before the coupon, so the lines add up.
- **Totals in view (`hasPinnedTotals`).** On wide screens, while Due today or the first renewal is below the window's edge, a bar at the foot of the summary shows them and scrolls to them when pressed (`PinnedTotals`). It isn't a second Pay button.
- **Order summary card on phones (`hasPhoneSummaryCard`).** Under the title, a slim card with the total opens to a read-only receipt (`OrderReceipt`). The cart cards follow in the page, and the totals and coupon sit just before Pay. The card isn't sticky. Pay sits in the page after the totals, with the money-back and legal lines under it, rather than in a bar pinned to the screen; the terms stay behind "View billing and renewal details" under Pay instead of repeating above it.
- **Domain search in a sheet on phones (`hasDomainSearchSheet`).** The search field opens a `<dialog>` from the bottom of the screen with the field and its results; it closes once a domain is added.
- **Payment methods as a list on phones (`hasPaymentList`).** One box of radios, the chosen method's fields inside its row, in place of the tiles.

Phones also get Variant 1's tighter layout: 16px sides, 24px between sections, 18px section headings, every field at 16px, a 44px tap area on the small underlined links, and the number pad for a US ZIP code.

Renewals list each item under its date while that adds three lines or fewer; past that, each date says what it includes and "Show breakdown" lists them.

`index.ts` imports `style.scss`. The stylesheet is downloaded with checkout for every visitor, control included, but it only applies inside the redesign's classes.

## Variant 2, Price clarity

Variant 1's cards, coupon, decline recovery, no cardholder name, total on Pay, domain search sheet and phone payment list, with two ideas of its own. It leaves out one page, Pay in the form, pinned totals and the phone summary card.

- **One step at a time (`hasStepScreens`, `step-screens.tsx`).** Your order, Contact information (or Billing information) and Payment each take the screen, under a tracker whose done steps go back. The summary's button reads "Continue to …" until payment, then it's Pay. Checkout opens on the order when there's something to choose there (a new plan's term, a domain, email); otherwise on the details, or on payment when those are on file. That's decided once the cart has loaded, so removing an item never skips past the order. Phones show "Step 1 of 3" and the step's name in place of the tracker.
- **Summary as rows (`hasSummaryRows`, `summary-rows.tsx`).** The summary lists each item with its price (rows fold away and grow in as the cart changes), then the totals, the step's button and the coupon in one card.

## Single-page signup (preview only, not in the experiment)

`single_page_signup` is a separate option built from the same components, for someone who has already picked a plan, signed in or not. Open `/checkout/unified/<plan>?checkout_redesign=signup`. It needs the flag `checkout/single-page-signup`, on in development, wpcalypso, stage and production, and off in horizon and test. It works with either setting of `checkout/redesign-2026`. Use a single Personal, Premium, Business or Commerce plan without a flow parameter. The one flow it allows is `coming_from_login`, which the email field's sign-in link adds on its way back, so someone who signs in to an existing account returns to single-page signup with their cart. Gift and renewal QA overrides do not apply. ExPlat never assigns it. It covers the plan checkout without a site (`unified`), signed in or out, which the two arms still leave on control, and a plan for a site the buyer has ([below](#for-a-site-the-buyer-has)).

The `isSignup` setting builds on Variant 1. Desktop shows domain search and contact details on the left, with the plan, totals and Pay in the summary. On phones the plan sits above the form and Pay comes last. Like Variant 1, it shows the payment methods as tiles on desktop and as a list on phones, and uses Variant 1's billing term radios.

- `signup-plans.ts` keeps the term the address names, so a plain `premium` is one year, picked on purpose (the pricing page opens at three years). It also accepts short names like `premium-2y` and `premium-3y`. Domains start at one year whatever the plan's term, so one that's free with the plan costs nothing today. Changing the plan later leaves domain terms alone.
- `cart-cards/plan-extras.tsx` shows the standalone value of included extras over the plan term when prices are available in the cart currency. Their total is added to the order's own saving in "You save", with its own line in the breakdown. The crossed-out prices still need legal review.
- `signup-loading.tsx` is the loading screen, laid out as the page will be. It shows from the first render for a signup address, before the cart can settle the arm; the two arms keep checkout's own.
- `signup-defaults.ts` marks added domains for unified checkout and supplies Coming Soon settings for the new site. Payment retries reuse the created site.
- `use-signup-cart-memory.ts` restores products and the coupon in the same tab for the same plan URL, on a refresh or Back and Forward only: a link from the pricing page starts from its own term. `use-signup-leave.ts` sends every way out (Back, the masterbar's Back, an emptied cart) to wordpress.com/pricing in the visitor's language, never to onboarding or `cancel_to`. A site's checkout is the exception. Checkout sets `signupCheckoutStore` and Calypso's `leaveCheckout()` reads it.
- Tracks (`lib/single-page-signup-tracks.ts`): `calypso_checkout_page_view` carries `checkout_variant: single_page_signup`. Creating the account records `calypso_user_registration_complete` and ties the visitor's earlier events to the new user. The pending page records `calypso_signup_complete` and `calypso_new_user_site_creation`. All three use the flow `single-page-signup`, and unlike onboarding's they don't call Google Analytics or the ad platforms.
- With `?claim_preview=<blog_id>`, checkout claims that preview site (made without an account) once the buyer has an account, and buys for it instead of making a site (`lib/submit-wpcom-transaction.ts`). The secret is in an HttpOnly cookie, set by the preview's claim link. If the claim fails, nothing is charged. With the flag `checkout/claim-preview` (development, wpcalypso and stage only), the preview is shown live at the top (`claim-preview/`), with the domain search in its address; if it can't be read, checkout goes on without it. The thank-you page then waits for the site to launch.
- `use-renewal-cost.ts` reads regular plan prices from the cart's variants.

### For a site the buyer has

`/checkout/<site>/<plan>?checkout_redesign=signup` shows the same page for a site's cart (`isExistingSiteCart`: a numeric cart key and no siteless type). Nothing links to it yet. These carts are also the experiment's, so this only happens with that query argument. A session with it is never asked about in ExPlat, so it isn't in the experiment either.

- **Control instead:** Jetpack, Gravatar domains, the WooCommerce app, gifts, renewals, any `flow`, bundles, onboarding's layout (StepContainerV2, which signup has no styles for), and a cart with anything but one plan and new domains. A site's cart is kept by the server, so an add-on left in it from before counts.
- **No new account or site:** `isSignup` in `checkout-main.tsx` is false, so there are no site params, signup Tracks events or remembered cart. Domains are added to the site's cart as they are.
- **Leaving** works as in any site's checkout (`checkoutBackUrl`, `cancel_to`, the previous page, then the site's plans), not the pricing page.
- **The plan card** names the site and shows an upgrade's credit. The domain search says the first year is free only if the site's cart does (`next_domain_is_free`). Renewal prices are the cart's own.
- **Tracks:** `calypso_checkout_page_view` has `has_site: true` beside `checkout_variant: single_page_signup`, and `false` for a new signup.

### Domain signup (no plan)

`single_page_signup_domains` is single-page signup for signed-out people who only want domains. Buyers already signed in keep the existing flow; someone who starts here and signs in partway keeps this tab’s handed-over cart and continues here. The domain search at `/start/domain` opens it: `/checkout/no-site?isDomainOnly=1&checkout_redesign=signup`. It needs the flag `checkout/single-page-signup-domains`, on in development and wpcalypso only. ExPlat never assigns it.

- It takes one or more new domain registrations and nothing else. Bundles, transfers, domain moves, gifts, renewals and 100-year domains keep the usual checkout, as do searches for an existing site.
- The buyer gets a domain-only site, as from the usual checkout, so creating the account must never ask for a site.
- `client/lib/domain-signup-cart` hands the domains and the coupon over in the tab. The address names no products, so a link opened elsewhere has nothing to buy and leads back to the search.
- Leaving goes to `checkoutBackUrl`, the search the buyer came from, not the pricing page.
- The `isDomainSignup` idea covers what differs on the page: the loading screen has no plan, the domains' heading never calls them optional, and domains added here aren't marked for unified checkout. It doesn't offer a plan.

Scope signup styles to `.is-single-page-signup` in `single-page-signup.scss`. Keep the experiment's settings unchanged.

## Outside this folder

These touchpoints change; everything else must stay inside the folder.

- **`config/*.json`:** the flag. It's `true` in development and wpcalypso, and `false` in horizon, stage, production and test.
- **`checkout-main.tsx`:**
  - settles the arm with `useCheckoutRedesignVariant`,
  - passes the redesign theme to `CheckoutProvider`,
  - passes the arm to `CheckoutMainContent` as a prop.
- **`checkout-main-content.tsx`:**
  - sets `is-checkout-redesign` on the body with `BodySectionCssClass` while a redesign arm is on, so the stylesheet can make the checkout header (outside the wrapper) transparent,
  - adds the arm's classes to `WPCheckoutWrapper` in the classic layout,
  - passes `isOnePage` to `CheckoutStepGroup`,
  - renders the cart cards and decline recovery when the arm's ideas say so.
- **`checkout-main.tsx`** also passes `shouldHideCardholderName` to `useCreatePaymentMethods`, and sends a failed payment to `paymentErrorStore` instead of the notice.
- **`composite-checkout`, `checkout-steps.tsx`:** the `isOnePage` option on `CheckoutStepGroup`, tested in `test/one-page-step-group.tsx`. It's generic and off by default.
- **The card form** (`payment-methods/credit-card/`, `use-create-payment-methods`): an optional `getCardholderName` (the contact details' name) that hides the name field while there is one and fills it at Pay. Without it, nothing changes.
- **The domain contact form** (`client/components/domains/contact-details-form-fields/`, `domain-contact-details.tsx`): optional props for Variant 1's stacked layout and "Buying for a business?". In that layout a US postcode asks for the number pad, which needs `inputMode` passed through `my-sites/domains/components/form/input.jsx`.
- **The VAT form** (`vat-form/index.tsx`, `tax-fields.tsx`): an `embedded` variant inside "Buying for a business?" and a `business-link` variant.

## Markup the stylesheet depends on

If one of these is renamed or restructured, the restyle silently stops applying to that part.

- **The wrapper and title:** `.checkout-wrapper`, `.checkout__main-title`.
- **The summary:**
  - `.checkout-sidebar-content`, `.checkout__summary-card`
  - `.wp-checkout-order-summary__section-title`, `__line-item`, `__subtotal`, `__subtotal-section`, `__total`
- **The steps:**
  - `.checkout-step__header h2` and its `span` (`StepTitle` has no class of its own)
  - `.checkout-step__stepper`
  - `.checkout-steps__step-complete-content`, `.checkout-steps__step-content`
- **Line items:** `.checkout-line-item`, `__title`, `__remove-product`.
- **The summary list the cart cards replace:** `.wp-checkout-order-summary__products-list`, hidden in Variant 1.
- **Buttons and fields:** `.checkout-button.is-status-primary`, `.form-text-input`, `.form-select`.

## Design decisions in code

- **Step numbers:** hidden, as in the design. That also hides the completed step's check icon, so the design must show completion another way.
- **Colours:** text uses `@wordpress/base-styles` `$gray-900` (#1e1e1e), the design's ink, and the summary pane uses `--studio-gray-0`. Calypso's semantic variables (`--color-text` and friends) resolve to different greys.
- **Discount green:** `--studio-green-60` in the theme, as in the design.
- **Type sizes:** on Calypso's scale where the design allows (`2rem`, `2.75rem`, `1rem`). The design's 13px and 20px come from `@wordpress/base-styles` variables, because 13px isn't on Calypso's stylelint scale. Due today and the phone section headings are the design's 18px (`1.125rem`), off the scale, each with a `scales/font-sizes` lint exception.

## Cart cards compared with the design

- **Remove asks first,** with today's dialog, rather than the design's Undo (decided to keep).
- **The two-year offer** uses today's saving calculation, and its button says "Switch".
- **Domain length** uses Calypso's `FormSelect` at the design's 130×32px, so its edge matches the contact form's selects.
- **Colours** come from the Calypso palette. The term rules are 8% black, as the design's; the save tag is `--studio-green-5` mixed 68% with white (the design's #CFEED3) with `--studio-green-70`; the offer uses `--studio-blue-0` and `--studio-blue-10`.
- **Save tags** are 11px (`$font-size-x-small`), not 10px, which isn't on the scale.
- **Icons** for items other than plans and domains are picked from the product slug, as a first pass.

## Domain search in the domains card

"Search for another domain" at the foot of the domains card is the domain search page's own search in a smaller form, not a new one:

- **`@automattic/domain-search`** has a new `DomainSearchInline`: one field, and a list of the top six suggestions under it. It uses the package's own context, queries, ranking (featured first) and price rules, so it shows what the search page would.
- **Adding** goes through `useAddSuggestionToCart`, lifted out of the results page's call to action, which uses it too. It checks availability, shows the trademark claims notice when needed, adds to the cart and records the add, exactly as the page does.
- **Prices** come from `useSuggestionPrice`, lifted out of the results page's price, which uses it too.
- **The cart and analytics** come from `WPCOMDomainSearchInline`, beside `WPCOMDomainSearch`, which uses the same `useWPCOMDomainSearchProps` (cart rules, free first domain, analytics), with flow `checkout`.
- **In this folder**, `cart-cards/domain-search-row.tsx` sets the vendor and the query, as the add-a-domain page does, and the card styles the field.

The search shows only for a site's cart, since it adds to that site's cart.

## Not tested in a browser

- **Wallets on one page** (the Continue before Apple Pay or Google Pay) need a browser with a wallet set up.
- **Decline recovery** needs a declined payment, for example a Store Sandbox decline card.
- **An applied coupon** in the totals needs a code that applies to the test cart.
- **Adding a domain from the phone sheet** was not run; opening, searching and closing were.

## Removing it

Delete this folder, its flags (`checkout/redesign-2026`, `checkout/redesign-2026-qa`, `checkout/single-page-signup`, `checkout/single-page-signup-domains` and `checkout/claim-preview`) from every `config/*.json`, the ExPlat experiment, and the touchpoints listed above. The `isOnePage` option and `getCardholderName` can stay or go; nothing else uses them.
