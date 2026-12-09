import { useTranslate } from 'i18n-calypso';
import { getRefundWindowCopy } from '../refund-policies';
import type { ResponseCart } from '@automattic/shopping-cart';

/**
 * "14-day money back guarantee" under Pay, worded as today's checkout words it
 * (naming the plan when the window is the plan's), with a shield and tick (a
 * guarantee, where two arrows read as "renews").
 */
export function MoneyBackLine( { cart }: { cart: ResponseCart } ) {
	const translate = useTranslate();
	const copy = getRefundWindowCopy( cart, translate );
	if ( ! copy ) {
		return null;
	}
	return (
		<p className="checkout-redesign-money-back">
			<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
				<path
					d="M8 1.75 2.75 3.75v4c0 3.1 2.2 5.6 5.25 6.5 3.05-.9 5.25-3.4 5.25-6.5v-4L8 1.75Z"
					stroke="currentColor"
					strokeWidth="1.3"
					strokeLinejoin="round"
				/>
				<path
					d="m5.75 8 1.6 1.6 2.9-3.1"
					stroke="currentColor"
					strokeWidth="1.3"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			</svg>
			{ copy }
		</p>
	);
}
