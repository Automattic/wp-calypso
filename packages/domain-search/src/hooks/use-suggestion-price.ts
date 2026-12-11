import { formatCurrency } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { useDomainSearch } from '../page/context';
import { DomainPriceRule, useSuggestion } from './use-suggestion';

export interface SuggestionPrice {
	price: string;
	salePrice?: string;
	renewPrice?: string;
}

/**
 * What a suggestion costs, by its price rule: hidden, paid once, a move, free
 * for the first year, or its price with any sale. Prices come from its
 * availability when that's loaded, which is the more current of the two.
 */
export const useSuggestionPrice = ( domainName: string ): SuggestionPrice | null => {
	const { queries } = useDomainSearch();
	const suggestion = useSuggestion( domainName );
	const { data: availability } = useQuery( queries.domainAvailability( domainName ) );

	const priceSource = availability ?? suggestion;

	if ( suggestion.price_rule === DomainPriceRule.HIDE_PRICE ) {
		return null;
	}

	if ( suggestion.price_rule === DomainPriceRule.ONE_TIME_PRICE ) {
		return { price: priceSource.cost };
	}

	if ( suggestion.price_rule === DomainPriceRule.DOMAIN_MOVE_PRICE ) {
		return { price: __( 'Move your existing domain' ) };
	}

	if ( suggestion.price_rule === DomainPriceRule.FREE_FOR_FIRST_YEAR ) {
		return {
			price: priceSource.cost,
			salePrice: formatCurrency( 0, priceSource.currency_code, { stripZeros: true } ),
			renewPrice: priceSource.renew_cost,
		};
	}

	// The availability endpoint returns a number, but the suggestion endpoint returns a string.
	// We need to format it manually in this case.
	const salePrice =
		typeof priceSource.sale_cost === 'number'
			? formatCurrency( priceSource.sale_cost, priceSource.currency_code, { stripZeros: true } )
			: priceSource.sale_cost;

	return { salePrice, price: priceSource.cost, renewPrice: priceSource.renew_cost };
};
