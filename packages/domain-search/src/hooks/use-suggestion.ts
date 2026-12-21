import { isDomainMoveInternal } from '@automattic/calypso-products';
import { useQuery } from '@tanstack/react-query';
import { addAvailabilityAsSuggestion } from '../helpers/add-availability-as-suggestion';
import { useDomainSearch } from '../page/context';
import type { DomainSuggestion } from '@automattic/api-core';

export enum DomainPriceRule {
	ONE_TIME_PRICE = 'ONE_TIME_PRICE',
	HIDE_PRICE = 'HIDE_PRICE',
	FREE_FOR_FIRST_YEAR = 'FREE_FOR_FIRST_YEAR',
	PRICE = 'PRICE',
	DOMAIN_MOVE_PRICE = 'DOMAIN_MOVE_PRICE',
}

export interface PriceRulesConfig {
	hidePrice?: boolean;
	oneTimePrice?: boolean;
	freeForFirstYear?: boolean;
	/**
	 * List of specific domain names that should always show $0 pricing (free for first year),
	 * regardless of the global freeForFirstYear flag. Used to keep a domain showing as $0 in
	 * the suggestion list after it has been added to the cart with a free-domain promotion.
	 */
	freeForFirstYearDomains?: string[];
	/**
	 * When set, only domains whose TLD is in this list get FREE_FOR_FIRST_YEAR pricing.
	 * All other TLDs show their real price. Takes precedence over freeForFirstYear.
	 */
	freeForFirstYearTlds?: string[];
}

export const getPriceRuleForSuggestion = ( {
	suggestion,
	priceRules,
}: {
	suggestion: Pick< DomainSuggestion, 'domain_name' | 'is_premium' | 'product_slug' >;
	priceRules: PriceRulesConfig;
} ) => {
	if ( priceRules.hidePrice ) {
		return DomainPriceRule.HIDE_PRICE;
	}

	if ( priceRules.oneTimePrice ) {
		return DomainPriceRule.ONE_TIME_PRICE;
	}

	if ( isDomainMoveInternal( suggestion ) ) {
		return DomainPriceRule.DOMAIN_MOVE_PRICE;
	}

	if ( suggestion.is_premium ) {
		return DomainPriceRule.PRICE;
	}

	if ( priceRules.freeForFirstYearDomains?.includes( suggestion.domain_name ) ) {
		return DomainPriceRule.FREE_FOR_FIRST_YEAR;
	}

	if ( priceRules.freeForFirstYearTlds ) {
		return priceRules.freeForFirstYearTlds.some( ( tld ) =>
			suggestion.domain_name.endsWith( '.' + tld )
		)
			? DomainPriceRule.FREE_FOR_FIRST_YEAR
			: DomainPriceRule.PRICE;
	}

	if ( priceRules.freeForFirstYear ) {
		return DomainPriceRule.FREE_FOR_FIRST_YEAR;
	}

	return DomainPriceRule.PRICE;
};

export const useSuggestion = ( domainName: string ) => {
	const { query, queries, config, events } = useDomainSearch();

	// Read the availability of the query, not of this card's domain: every card's
	// position must count the FQDN that useSuggestionsList puts first.
	const { data: fqdnAvailability } = useQuery( {
		...queries.domainAvailability( query ),
	} );

	const { data, isError } = useQuery( {
		...queries.domainSuggestions( query ),
	} );

	// Match useSuggestionsList, which treats a failed request as an empty list: the
	// FQDN card it renders from the availability result must still resolve here.
	const cachedSuggestions = data ?? ( isError ? [] : undefined );

	if ( cachedSuggestions ) {
		const suggestions =
			fqdnAvailability && query === fqdnAvailability.domain_name
				? addAvailabilityAsSuggestion( cachedSuggestions, fqdnAvailability )
				: cachedSuggestions;

		const suggestionPosition = suggestions.findIndex(
			( suggestion ) => suggestion.domain_name === domainName
		);

		if ( suggestionPosition === -1 ) {
			events.onSuggestionNotFound( domainName );
			throw new Error( `Suggestion not found for domain: ${ domainName }` );
		}

		const suggestion = suggestions[ suggestionPosition ];

		return {
			...suggestion,
			position: suggestionPosition,
			price_rule: getPriceRuleForSuggestion( { suggestion, priceRules: config.priceRules } ),
		};
	}

	throw new Error( `Suggestion not found for domain: ${ domainName }` );
};
