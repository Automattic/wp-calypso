/** Short names for the longer terms (`personal-2y`), which the cart doesn't know, and their plans. */
const PLANS_BY_SHORT_NAME: Record< string, string > = {
	'personal-2y': 'personal-bundle-2y',
	'personal-3y': 'personal-bundle-3y',
	'premium-2y': 'value_bundle-2y',
	'premium-3y': 'value_bundle-3y',
	'business-2y': 'business-bundle-2y',
	'business-3y': 'business-bundle-3y',
	'ecommerce-2y': 'ecommerce-bundle-2y',
	'ecommerce-3y': 'ecommerce-bundle-3y',
};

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

const SIGNUP_PLANS = new Set( [
	...Object.keys( THREE_YEAR_PLANS ),
	...Object.keys( PLANS_BY_SHORT_NAME ),
	...Object.values( PLANS_BY_SHORT_NAME ),
	'personal-bundle-monthly',
	'value_bundle_monthly',
	'business-bundle-monthly',
	'ecommerce-bundle-monthly',
	...[ 'personal', 'premium', 'business', 'ecommerce' ].flatMap( ( plan ) =>
		[ 'monthly', '2-years', '3-years' ].map( ( term ) => `${ plan }-${ term }` )
	),
] );

export function isSignupPlan( alias?: string ) {
	return !! alias && SIGNUP_PLANS.has( alias );
}

export function hasSignupProducts(
	products: { product_slug: string; is_domain_registration?: boolean }[]
) {
	const plans = products.filter( ( product ) => isSignupPlan( product.product_slug ) );
	return (
		plans.length === 1 &&
		products.every(
			( product ) =>
				product === plans[ 0 ] ||
				( product.is_domain_registration ?? product.product_slug === 'domain_reg' )
		)
	);
}

/**
 * The product to open checkout with: a yearly plan starts at three years.
 * An address that names another term (`personal-monthly`, `personal-2-years`,
 * or `personal-2y` for short) keeps it, and so does anything that isn't one of
 * these plans.
 */
export function getSignupProductAlias< T extends string | null | undefined >( productAlias: T ) {
	return (
		productAlias &&
		productAlias
			.split( ',' )
			.map( ( alias ) => PLANS_BY_SHORT_NAME[ alias ] ?? THREE_YEAR_PLANS[ alias ] ?? alias )
			.join( ',' )
	);
}
