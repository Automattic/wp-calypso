type SignupPlan = 'personal' | 'premium' | 'business' | 'ecommerce';

const plansByAlias = new Map< string, { plan: SignupPlan; product: string } >();

function registerPlan( plan: SignupPlan, slug: string, monthly: string ) {
	// Yearly links default to three years. Preserve explicitly selected terms.
	for ( const alias of [ plan, slug ] ) {
		plansByAlias.set( alias, { plan, product: `${ slug }-3y` } );
	}
	for ( const term of [ '2y', '3y' ] ) {
		const product = `${ slug }-${ term }`;
		plansByAlias.set( `${ plan }-${ term }`, { plan, product } );
		plansByAlias.set( product, { plan, product } );
	}
	for ( const product of [
		monthly,
		`${ plan }-monthly`,
		`${ plan }-2-years`,
		`${ plan }-3-years`,
	] ) {
		plansByAlias.set( product, { plan, product } );
	}
}

registerPlan( 'personal', 'personal-bundle', 'personal-bundle-monthly' );
registerPlan( 'premium', 'value_bundle', 'value_bundle_monthly' );
registerPlan( 'business', 'business-bundle', 'business-bundle-monthly' );
registerPlan( 'ecommerce', 'ecommerce-bundle', 'ecommerce-bundle-monthly' );

export function getSignupPlan( alias?: string ) {
	return plansByAlias.get( alias ?? '' );
}

export function hasSignupProducts(
	products: { product_slug: string; is_domain_registration?: boolean }[]
) {
	const plans = products.filter( ( product ) => plansByAlias.has( product.product_slug ) );
	return (
		plans.length === 1 &&
		products.every(
			( product ) =>
				product === plans[ 0 ] ||
				( product.is_domain_registration ?? product.product_slug === 'domain_reg' )
		)
	);
}
