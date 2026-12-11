import { formatCurrency } from '@automattic/number-formatters';
import {
	DomainPriceRule,
	getPriceRuleForSuggestion,
	type PriceRulesConfig,
} from '../../hooks/use-suggestion';
import type { NamePulseDomainResult } from './types';

export type NamePulsePricing = Pick<
	NamePulseDomainResult,
	| 'cost'
	| 'raw_price'
	| 'sale_cost'
	| 'renew_cost'
	| 'currency_code'
	| 'is_premium'
	| 'policy_notices'
>;

export const pickPricing = ( entry: NamePulsePricing ): NamePulsePricing => ( {
	cost: entry.cost,
	raw_price: entry.raw_price,
	sale_cost: entry.sale_cost,
	renew_cost: entry.renew_cost,
	currency_code: entry.currency_code,
	is_premium: !! entry.is_premium,
	policy_notices: entry.policy_notices,
} );

export const formatNamePulsePrice = ( amount: number, currencyCode: string ) =>
	formatCurrency( amount, currencyCode, { stripZeros: true } );

/**
 * Only `sale_cost` is a bare number, so a sale needs a known currency to render.
 */
export const getNamePulseSalePrice = ( {
	sale_cost: saleCost,
	currency_code: currencyCode,
}: Pick< NamePulsePricing, 'sale_cost' | 'currency_code' > ) =>
	typeof saleCost === 'number' && currencyCode
		? formatNamePulsePrice( saleCost, currencyCode )
		: undefined;

/**
 * Applies the classic page's free first year rule. The other classic rules belong
 * to flows that do not show Name Pulse, so every other name is priced as usual.
 */
export const getNamePulsePriceRule = (
	result: Pick< NamePulseDomainResult, 'domain_name' | 'is_premium' >,
	priceRules: PriceRulesConfig
) =>
	getPriceRuleForSuggestion( {
		suggestion: {
			domain_name: result.domain_name,
			...( result.is_premium ? { is_premium: true as const } : {} ),
			product_slug: 'domain_registration',
		},
		priceRules,
	} ) === DomainPriceRule.FREE_FOR_FIRST_YEAR
		? DomainPriceRule.FREE_FOR_FIRST_YEAR
		: DomainPriceRule.PRICE;
