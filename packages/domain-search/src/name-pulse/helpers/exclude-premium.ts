import type { NamePulseDomainResult } from './types';

/**
 * Keeps the typed domain, which is not a suggestion, and a name the reader just
 * tried to add to the cart, so its row does not vanish under the cursor.
 */
export const excludePremium = (
	results: NamePulseDomainResult[],
	typedDomain?: string
): NamePulseDomainResult[] =>
	results.filter(
		( result ) => ! result.is_premium || result.is_cart_check || result.domain_name === typedDomain
	);
