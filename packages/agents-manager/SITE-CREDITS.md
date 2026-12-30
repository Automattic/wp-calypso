# Site credits

Chats outside the dock that show the site's AI credits, such as Image Studio, use these exports so they match the dock.

## Balance

- `parseLiveCreditsStatus( value, siteId, locale )` turns a site's allowance snapshot into a `CreditsStatus`, or `undefined` if the snapshot isn't valid. `locale` is the language of the reset date: pass the value of `useLocale()` from `@automattic/i18n-utils`.
- `CreditsMeter` shows that status. Its toggle is a ring of all credits left, top-ups included, against one period's plan allowance, in the primary blue: full while at least a period's worth is left, and empty only at 0. An empty ring is drawn as a grey circle, so the toggle stays visible. Its tooltip gives the combined balance. Its popover leads with the same total, and then lists each pool, leaving out Top-ups at 0 as `/credits` does. The Top-ups row says that they are used after the plan and never expire. The `/credits` reply draws the same details, through `CreditsDetails`.
- `formatCreditsShort()` formats an amount such as "800" or "8.5k", rounding down.
- `isCreditsLow( status )` says whether the balance runs low: the toggle's label leads with "Low on credits:", and the low-balance notice shows. A paid plan runs low when its combined balance, plan and top-ups together, falls below 25% of the plan's monthly allowance (the plan pool's `total`), such as 2,499 credits of a 10,000-credit plan. A paid status without that allowance never runs low. Free plans run low by the same rule, when the remaining share of the free allowance (`percent`) is below 25%. Neither runs low at 0, which is out of credits.

## Purchase links

`getCreditsPurchaseLink( status, site, aiSessionId? )` picks the dock's link by the site's plan. It takes the site's domain or ID, and returns `undefined` for an unknown plan.

| Plan               | Link        | Destination                          |
| ------------------ | ----------- | ------------------------------------ |
| Personal, Premium  | Upgrade     | The plans page                       |
| Business, Commerce | Add credits | Checkout for one 100,000-credit pack |

`getTopUpPurchaseLink( site, aiSessionId? )` gives the Add credits link for any plan, for the second offer below.

Both links carry:

- **`source`**: `CREDITS_UPGRADE_SOURCE`, which Tracks events also send as `ref`.
- **`ai_session_id`**: the session the chat's click event sends, which joins a purchase to the click and the conversation behind it. Checkout saves it on the purchase, and the plans page passes it on to checkout. A missing or empty session, or `none`, leaves it out.

Add credits also carries a return address: the page it was clicked on, without `plan_upgraded`. On Calypso and the Dashboard, checkout gets that page as `redirect_to` and `cancel_to`. On a wp-admin page whose host is the site's domain, it gets the page as `redirect_to` and `checkoutBackUrl`, while `cancel_to`, which takes no wp-admin page, goes through Calypso as below. Anywhere else, and for a site given by ID, both go through Calypso: `/post/<site>/<id>` for a post, `/site-editor/<site>` with the page's query for the site editor, or else the site's home. Upgrade carries neither: the plans page would pass `redirect_to` on to checkout, which then skips its own pages after a plan purchase, and only its downgrade and renewal buttons read `cancel_to`.

## Who can buy

Checkout refuses an upgrade from most people who didn't buy the plan, though any site admin can buy a credits pack. So pass the plan's link and the Add credits link through `getCreditsPurchaseOptions( planLink, topUpLink, access )`, with the `access` that `parseCreditsAccess()` reads from the `/ai/credits` response. It gives the first offer as `purchaseUrl` and `purchaseKind`, and Add credits as a second offer in `topUpUrl`:

| Person                                                        | Personal, Premium               | Business, Commerce                              |
| ------------------------------------------------------------- | ------------------------------- | ----------------------------------------------- |
| Plan buyer (`can_upgrade: true`)                              | Upgrade, then Add credits       | Add credits                                     |
| Other admin (`can_buy_credits: true`, no `can_upgrade: true`) | Add credits                     | Add credits                                     |
| Non-admin (`can_buy_credits: false`)                          | "Ask a site admin to add more." | "Ask a site admin to add more."                 |
| Unknown (no `can_buy_credits`)                                | Nothing                         | Nothing                                         |
| Anyone on a staging site (`is_staging: true`)                 | —                               | "Credits are shared with your production site." |

Someone who can't buy gets `askToUpgrade: 'site-admin'` and a `purchaseHint` for `CreditsMeter` to show instead of the buttons. A staging site shares its production site's credits and can't buy any, so on a paid plan the link builder knows it gets `askToUpgrade: 'production-site'` and that hint, whoever the person is. Otherwise nothing shows, as on any site.

## Calls to action

- `getCreditsPurchaseAction( options )` turns `getCreditsPurchaseOptions()`'s result into a button labelled Upgrade or Add credits that opens in a new tab. The chat notice's `action` and `CreditsMeter`'s `action` both take it; add an `onClick` to record the click. Build the second offer from `{ purchaseUrl: topUpUrl, purchaseKind: 'top_up' }` for their `secondaryAction`. The low and zero-balance notices, the popover, `/credits` and the refusal card show both.
- `getCreditsNoticeMessage( level, remaining, askToUpgrade? )` gives the low (`low`) or zero-balance (`out`) notice, naming who to ask, or that a staging site's credits come from its production site.

## Top-ups

- Once plan credits run out, the chat and Image Studio show no notice while top-ups keep the combined balance healthy. The ring and popover show the top-ups left, and the low notice shows once the combined balance is low.
- `getCreditsAdded( previous, purchased )` and `getTopUpCreditsPurchased( snapshot, siteId )` (read through the balance parser) spot a top-up between two balances; the first balance only sets the baseline. `getCreditsAddedNotice( amount, action? )` gives the “100,000 credits added” confirmation, which the chat and Image Studio show for `CREDITS_ADDED_NOTICE_DURATION` (5 seconds) unless a low or zero-balance notice takes its place.
- The Agent composer confirms a top-up for five seconds when a balance update reports more purchased credits than the last update for the same visit that could read them. While the confirmation offers Continue (after a credits refusal whose question can be resent), the five seconds start when the next turn starts or the thread is emptied. It shows the amount added without a purchase link, and announces it to screen readers each time the composer shows it, for example on reopening the chat. The composer shows its low-credit warning when the combined balance is below the usual threshold, even during the confirmation. The meter and popover still show the top-up balance.

## Refusals

In the dock, a reply the server refuses because the site has used all its credits (`ai_credit_allowance_exhausted`) shows a message card in the thread, through agenttic-ui's `errorNotice`, in place of the error's text: "Your message wasn’t sent", or "Your request didn’t complete" when an agent message (a reply, or a tool's message such as a block edit's summary, even a failed edit's message, which the thread doesn't show) came after the latest typed question, then "Add credits to keep working." with Add credits as the card's link. When both are offered, as to the buyer of a plan that upgrades first, it says "Upgrade or add credits to keep working." with Upgrade and Add credits as two links below, each opening a new tab, and the card itself is no link. Someone who can't buy gets the title alone; on a staging site, "Credits are shared with your production site." under it. It shows while the error does and the thread has messages, and stays as a record once credits are back; while the balance is unknown, as after a failed read, the last card stays, and a refusal that brings no balance keeps the error's text until a read lands. The next turn or New chat drops it. The notice above the composer stays meanwhile: the zero-balance notice with its button, which also says who to ask (a failed read drops it with the zero until a read lands), and then the top-up confirmation after a purchase or "Your site has credits again." after a reset or upgrade, with Continue, which sends the composer's text, or the refused question's when the composer is empty, through the composer's retry send; a question with images is asked again by hand. After a top-up, a confirmation that offers Continue stays until the next turn starts or the thread is emptied, then clears after five seconds, without Continue; one that offers none clears after five seconds. The credits popover doesn't open by itself. A click on the card, or on either of its two links, sends the usual `cta_clicked` event with `placement: 'refusal'`, Add credits after Upgrade with `cta_type: 'top_up'` and `cta_position: 'secondary'`, with the balance it last showed while the current one is unknown; clicks on the composer's notice send `placement: 'notice'`, and on the popover `placement: 'popover'`. The credits-back notice sends nothing, and a low notice it covers records `notice_shown` once it shows. Other credits refusals, and Reader Chat, keep the error's text.

## The /credits command

Typing exactly `/credits` (trimmed, lowercase) in the WordPress Agent's composer answers in the browser, through `useCreditsCommand()`: the text is never sent, so there is no model call, no credits spent and no usage added to the site. The thread shows the question as the user's own bubble, then a UI-only reply (`CreditsAnswer`): "Here’s where your site credits stand.", a "Site credits" card with the popover's details: the total (the combined balance, also when more is available than the plan holds and the top-ups are unknown), the plan with its reset date, percent left, bar and credits left, the top-ups (hidden at 0), and the used-up message at 0. Then, in the same card, comes one sentence saying what the purchases get, joined by "or" when there are two, with the buttons below, or who to ask: "Upgrade to Premium plan with 30k monthly credits included, or add 100k one-time credits." The buttons stay "Upgrade" and "Add credits", as in the meter, since people can choose another plan on the plans page Upgrade opens. The plan is the next one with more credits (`upgrade_plan_tier`), which Business and Commerce don't have. Its name comes from the server in the user's language (`upgrade_plan_name`, from the plan's Store product), so no plan name is written here, and its credits from `upgrade_credits_limit`; without a name Upgrade reads "Upgrade to a higher plan with more monthly credits included". Add credits alone reads "Add 100k one-time credits." `getCreditsOffer( kinds, status )` gives the sentence. It offers what the meter does, by the rule under Who can buy. Who to ask shows only when nothing can be bought. It is built from the balance `useCredits()` already holds as `creditsAnswer`, and shows it as of the ask. A click sends the usual `cta_clicked` event with `placement: 'credits_card'` and its own `cta_type` (`upgrade` or `top_up`), counted against the balance the card showed even after a later read fails. The reply is announced to screen readers when it appears, not again when the chat remounts. Neither message is in the agent's client history, so neither is sent as history; the question carries `isUiOnly` so that a rebuilt thread keeps it, as it keeps the reply. A reload or a history load loses both, since the server has no record of either.

The credits gate lets `/credits` through at a zero balance, since that is when it is most wanted.

Every state of the balance read gets a local reply, so `/credits` never goes to the model on a site that has credits to read:

- **Balance known:** the card and purchases above.
- **A read failed after a balance was known:** a 5xx, a network error, or an unreadable answer keeps the meter's balance, so the reply is the one above, and the read is tried again after 2, 5 and 15 seconds. A zero isn't kept, since the read can't confirm it and credits may have been bought elsewhere, so Send goes through and the server enforces the limit. Once the balance is gone, as then or after an invalid answer, the reply gives the last known balance, with "I couldn’t refresh your credits just now. This is the last balance I have." and no purchases.
- **Still loading:** "I’m still loading your site credits. Try again in a moment."
- **A read failed with no balance known (a 5xx, a network error, an unreadable answer, an invalid answer):** "I couldn’t check your site credits right now. Try again in a moment." This never says the site has no credits, and a 5xx, a network error, or an unreadable answer is tried again as above, so the meter shows once a retry reads the balance.
- **No AI credits (the read answers 404 or has no credits data, or the host sets `isMetered: false`):** "This site has no AI credits, so there’s no balance to show." No numbers, no upgrade.

Only when credits are off (Reader chat), the balance is a mock, or the read can't run (no site, or no auth provider for it) is the command not handled; it then goes out as any other message.

Only the composer handles it: the host bridge and Retry send the text as it is. Like any message, it waits while a turn runs, and images attached to the draft stay attached.

## Tracks

The credits events send these values, so other chats report the same as the dock:

- `getCreditsCtaType( purchaseKind, askToUpgrade? )` gives `cta_type`: a click sends the kind clicked, and `notice_shown` sends the first offer's: `contact_admin` for someone who can't buy, and `none` on a staging site.
- `getCreditsUserRole( canBuyCredits, isStaging? )` gives `user_role`: `admin` or `non_admin` by `can_buy_credits`, and `none` on a staging site or when the read didn't say.
- A click also sends `cta_position`: `secondary` for Add credits shown after Upgrade, and `primary` for the first or only offer.
- `getTopUpCreditsLeft( status )` gives `top_up_credits_left`: the top-up balance, `0` for a used-up pack, or `none` when the site never bought any, or the balance can't read them.
- `getAgentEnvironment( contextProvider? )` gives `agent_environment`: the `environment` from a chat's `contextProvider`, unchanged, or `none` when it's missing or can't be read.
