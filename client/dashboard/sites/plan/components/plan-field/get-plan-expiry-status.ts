import { SubscriptionBillPeriod } from '@automattic/api-core';
import { translationExists } from '@automattic/i18n-utils';
import { __, sprintf } from '@wordpress/i18n';
import {
	getExpiredRenewalTitle,
	getExpiringSoonCopy,
	getExpiringSoonRenewalTitle,
} from '../../../../billing/purchase-status/utils/purchase-expiry-copy';
import { getPlanExpiryUrgency } from '../../../../components/plan-expiry-notice';
import { formatDate, getCalendarDaysUntil } from '../../../../utils/datetime';
import { wpcomLink } from '../../../../utils/link';
import { getRenewalUrlFromPurchase } from '../../../../utils/purchase';
import { isSitePlanTrial } from '../../../../utils/site-plan';
import { getSitePlanUpgradeUrl } from '../../../../utils/site-url';
import type { Purchase, Site } from '@automattic/api-core';

export type PlanExpiryCta = 'renew' | 'upgrade';

export interface PlanExpiryStatus {
	intent: 'warning' | 'error';
	text: string;

	/**
	 * Whether `text` names the plan, so that the plan's name need not be shown
	 * beside it as well. False only in a locale yet to translate that wording.
	 */
	namesPlan: boolean;

	/** Renewal checkout, left out when the viewer is not the one who can renew. */
	href?: string;

	/** What `href` leads to, for the click event. Absent along with it. */
	cta?: PlanExpiryCta;

	/**
	 * Tooltip naming the expiry date, which the wording leaves out to keep the
	 * column short. Absent when we have no date to name.
	 */
	title?: string;

	/**
	 * Which stage this is, under the names `Expiry_Data::STATE_*` gives them in
	 * jetpack-mu-wpcom, so that this surface's events line up with the wp-admin
	 * banner's. The third state there, a plan past its grace period, never
	 * reaches here: the site is back on the free plan by then.
	 */
	state: 'approaching_expiry' | 'expired_grace';

	/**
	 * Days until expiry, negative once past it, as `days_remaining` counts them
	 * in wp-admin. Absent when the reader has no subscription to read a date
	 * from — see the comment on the purchase below.
	 */
	daysRemaining?: number;
}

/**
 * "Premium expires soon" or "Premium expired": one pill that stands in for the
 * plan's name and its state, leaving the date to the tooltip. In a locale yet to
 * translate that wording, the older one stands beside the plan's name instead,
 * or nothing at all where that is untranslated too.
 */
function getStatusText(
	state: PlanExpiryStatus[ 'state' ],
	planName: string,
	fallback: string | null
): Pick< PlanExpiryStatus, 'text' | 'namesPlan' > | null {
	if ( state === 'expired_grace' ) {
		if ( translationExists( '%(planName)s expired' ) ) {
			// translators: %(planName)s is the name of a plan, e.g. "Premium"
			return { text: sprintf( __( '%(planName)s expired' ), { planName } ), namesPlan: true };
		}
	} else if ( translationExists( '%(planName)s expires soon' ) ) {
		return {
			// translators: %(planName)s is the name of a plan, e.g. "Premium"
			text: sprintf( __( '%(planName)s expires soon' ), { planName } ),
			namesPlan: true,
		};
	}

	return fallback ? { text: fallback, namesPlan: false } : null;
}

function formatExpiryDate( purchase: Purchase, locale: string ): string {
	return formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } );
}

/**
 * Why an admin who is not the subscriber is being told about an expiry they
 * cannot act on. The same sentence the plans page and the wp-admin banner use,
 * so all three explain it the same way.
 */
function getNotTheSubscriberTitle(): string {
	return __(
		'This plan was purchased by a different WordPress.com account. To manage this plan, log in to that account or contact the account owner.'
	);
}

/** Tooltip for a lapsed plan, naming the date the wording leaves out. */
function getExpiredTitle( purchase: Purchase | undefined, locale: string ): string | undefined {
	if ( ! purchase ) {
		return undefined;
	}
	return getExpiredRenewalTitle( formatExpiryDate( purchase, locale ) ) ?? undefined;
}

/**
 * Where to send someone who wants their plan back, or `undefined` when renewing
 * it is not theirs to do.
 */
function getRenewUrl(
	site: Site,
	purchase?: Purchase
): { href: string; cta: PlanExpiryCta } | undefined {
	if ( ! site.plan?.user_is_owner ) {
		return undefined;
	}

	// A trial has no subscription to renew, so keeping the site's features
	// means buying a plan instead.
	if ( isSitePlanTrial( site ) ) {
		return { href: getSitePlanUpgradeUrl( site ), cta: 'upgrade' };
	}

	// Renewing from the subscription ID is the more precise route, but the
	// purchase may not have loaded yet — and for a plan that is still the site's
	// current one, checking out its product slug renews it just the same.
	return {
		href: purchase
			? getRenewalUrlFromPurchase( purchase )
			: wpcomLink( `/checkout/${ site.slug }/${ site.plan.product_slug }` ),
		cta: 'renew',
	};
}

/**
 * How to describe a site's plan in the sites list, or null for a plan that is
 * renewing normally and has nothing to say for itself.
 *
 * `purchase` is the site's plan subscription, which only the subscriber has:
 * see `useSitePlanPurchase`.
 */
export function getPlanExpiryStatus(
	site: Site,
	purchase: Purchase | undefined,
	locale: string,
	planName: string
): PlanExpiryStatus | null {
	// Past its expiry date but still the site's plan: the subscription is in
	// the grace period, where renewing restores everything. Taken from the site
	// rather than the subscription so that it shows for everyone who can see
	// the site, not only the subscriber who can act on it.
	if ( site.plan?.expired ) {
		const renewal = getRenewUrl( site, purchase );
		const fallback = __( 'Plan expired' );

		return {
			intent: 'error',
			...( getStatusText( 'expired_grace', planName, fallback ) ?? {
				text: fallback,
				namesPlan: false,
			} ),
			href: renewal?.href,
			cta: renewal?.cta,
			title: renewal ? getExpiredTitle( purchase, locale ) : getNotTheSubscriberTitle(),
			state: 'expired_grace',
			daysRemaining: purchase
				? getCalendarDaysUntil( new Date( purchase.expiry_date ) )
				: undefined,
		};
	}

	// Everything below counts down to a date only the subscription carries, and
	// `/me/purchases` hands one over to nobody but its owner. A plan somebody
	// else pays for therefore shows its name alone until it actually lapses.
	if ( ! purchase ) {
		return null;
	}

	const urgency = getPlanExpiryUrgency( purchase );

	// `info` is the far-off end of the same scale — a date worth mentioning in a
	// notice, but not worth coloring a column over.
	if ( urgency !== 'warning' && urgency !== 'error' ) {
		return null;
	}

	// wp-admin holds a monthly plan to a 7-day notice window
	// (`Expiry_Data::MONTHLY_NOTICE_DAYS`), because a monthly term is shorter
	// than the 60-day annual window: warning on day 28 of a 31-day term would
	// mean warning for most of the plan's life. Let a sub-annual term reach the
	// error window before saying anything, so the two surfaces agree.
	if (
		urgency === 'warning' &&
		purchase.bill_period_days < SubscriptionBillPeriod.PLAN_ANNUAL_PERIOD
	) {
		return null;
	}

	const text = getStatusText(
		'approaching_expiry',
		planName,
		getExpiringSoonCopy( new Date( purchase.expiry_date ) )?.text ?? null
	);

	// Only reached in a locale that has translated none of the wording. A color
	// with no words says nothing, and an English sentence in a translated column
	// says the wrong thing, so the plan shows its name alone until the
	// translation lands.
	if ( ! text ) {
		return null;
	}

	const expiryDate = formatExpiryDate( purchase, locale );

	return {
		intent: urgency,
		...text,
		href: getRenewalUrlFromPurchase( purchase ),
		cta: 'renew',
		title: getExpiringSoonRenewalTitle( expiryDate ) ?? expiryDate,
		state: 'approaching_expiry',
		daysRemaining: getCalendarDaysUntil( new Date( purchase.expiry_date ) ),
	};
}
