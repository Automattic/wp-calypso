import { useState } from 'react';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

/**
 * The domain the preview shows as its address: the one picked last, for as long
 * as it's in the cart. The cart's own order doesn't say which that is.
 */
export function useChosenDomain(
	products: Pick< ResponseCartProduct, 'is_domain_registration' | 'meta' >[]
): string | undefined {
	const domains = products
		.filter( ( product ) => product.is_domain_registration )
		.map( ( product ) => product.meta );
	const [ seen, setSeen ] = useState( { domains, chosen: domains.at( 0 ) } );
	if ( seen.domains.join() === domains.join() ) {
		return seen.chosen;
	}
	const added = domains.find( ( domain ) => ! seen.domains.includes( domain ) );
	const kept = domains.find( ( domain ) => domain === seen.chosen );
	const chosen = added ?? kept ?? domains.at( 0 );
	setSeen( { domains, chosen } );
	return chosen;
}
