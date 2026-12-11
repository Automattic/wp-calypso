import { isWpComProductRenewal } from '@automattic/wpcom-checkout';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { useTranslate } from 'i18n-calypso';

/**
 * What a renewal buys, as the design words it: "Renewal until <date>", from the
 * date the subscription runs to after this purchase. Null when it isn't a
 * renewal or the cart doesn't say.
 */
export function getRenewalUntil(
	product: ResponseCartProduct,
	locale: string,
	translate: ReturnType< typeof useTranslate >
) {
	const runsUntil = product.subscription_post_purchase_expiry_date;
	const parsed = runsUntil ? new Date( runsUntil ) : null;
	if ( ! isWpComProductRenewal( product ) || ! parsed || isNaN( parsed.getTime() ) ) {
		return null;
	}
	const date = new Intl.DateTimeFormat( locale, {
		month: 'long',
		day: 'numeric',
		year: 'numeric',
	} ).format( parsed );
	return translate( 'Renewal until %(date)s', { args: { date } } );
}
