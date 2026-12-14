import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

/** The yearly plans, as a checkout address names them, and the same plan for three years. */
const THREE_YEAR_PLANS: Record< string, string > = {
	personal: 'personal-bundle-3y',
	'personal-bundle': 'personal-bundle-3y',
	premium: 'value_bundle-3y',
	value_bundle: 'value_bundle-3y',
	business: 'business-bundle-3y',
	'business-bundle': 'business-bundle-3y',
	ecommerce: 'ecommerce-bundle-3y',
	'ecommerce-bundle': 'ecommerce-bundle-3y',
};

/**
 * The product to open checkout with: a yearly plan starts at three years.
 * An address that names another term (`personal-monthly`, `personal-2-years`)
 * keeps it, and so does anything that isn't one of these plans.
 */
export function withThreeYearPlan< T extends string | null | undefined >( productAlias: T ) {
	return (
		productAlias &&
		productAlias
			.split( ',' )
			.map( ( alias ) => THREE_YEAR_PLANS[ alias ] ?? alias )
			.join( ',' )
	);
}

/**
 * A domain picked in the search, for two years. The cart lowers it to the most
 * years its ending allows.
 */
export function withTwoYearRegistration(
	product: MinimalRequestCartProduct
): MinimalRequestCartProduct {
	return { ...product, volume: 2 };
}
