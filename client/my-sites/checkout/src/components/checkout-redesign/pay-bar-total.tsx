import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { useTranslate } from 'i18n-calypso';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { formatTotal } from './cart-cards/prices';
import { getRenewals } from './summary-renewals';
import { useRenewalCost } from './use-renewal-cost';

/**
 * Phone only: the line above Pay in the bar pinned to the bottom of the
 * screen, with what's due today and, on the right, the next charge.
 */
export function PayBarTotal() {
	const translate = useTranslate();
	const locale = useLocale();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const getCost = useRenewalCost();
	const renewals = getRenewals( responseCart.products, undefined, false, getCost );
	const next = renewals.length
		? renewals.reduce( ( soonest, renewal ) => ( renewal.date < soonest.date ? renewal : soonest ) )
		: undefined;
	const nextAmount = next
		? renewals
				.filter( ( renewal ) => renewal.date.getTime() === next.date.getTime() )
				.reduce( ( sum, renewal ) => sum + renewal.amount, 0 )
		: 0;

	return (
		<div className="checkout-redesign-pay-bar">
			<span className="checkout-redesign-pay-bar__due">
				<strong>{ formatTotal( responseCart.total_cost_integer, responseCart.currency ) }</strong>
				<span>{ translate( 'due today' ) }</span>
			</span>
			{ next && (
				<span className="checkout-redesign-pay-bar__next">
					{ translate( 'Then %(price)s plus tax, %(date)s', {
						args: {
							price: formatTotal( nextAmount, responseCart.currency ),
							date: new Intl.DateTimeFormat( locale, {
								month: 'short',
								day: 'numeric',
								year: 'numeric',
							} ).format( next.date ),
						},
					} ) }
				</span>
			) }
		</div>
	);
}
