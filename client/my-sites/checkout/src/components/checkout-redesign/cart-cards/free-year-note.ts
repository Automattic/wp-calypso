import { useTranslate } from 'i18n-calypso';
import { useCheckoutRedesignIdeas } from '../ideas-context';
import { formatPrice } from './prices';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

/**
 * The note on the plan's own domain. Where a domain starts at two or three
 * years (`hasLongerTermDefaults`), "free" alone would hide that the years after the
 * first are paid today, so it says what they cost.
 */
export function useFreeYearNote() {
	const translate = useTranslate();
	const { hasLongerTermDefaults } = useCheckoutRedesignIdeas();
	return ( product: ResponseCartProduct ) => {
		const paidYears = ( product.volume ?? 1 ) - 1;
		if ( ! hasLongerTermDefaults || paidYears < 1 || product.item_subtotal_integer === 0 ) {
			return translate( 'Free for the first year' );
		}
		const price = formatPrice( product.item_subtotal_integer, product.currency );
		if ( paidYears === 1 ) {
			return translate( 'First year free, then %(price)s', {
				args: { price },
				comment: 'A domain registered for two years: what the second costs, paid today.',
			} );
		}
		return translate( 'First year free, then %(price)s for %(years)d years', {
			args: { price, years: paidYears },
			comment:
				'A domain registered for three years or more: what the years after the first cost in total, paid today.',
		} );
	};
}
