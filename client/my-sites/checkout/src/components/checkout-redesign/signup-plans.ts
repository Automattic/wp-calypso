type SignupPlan = 'personal' | 'premium' | 'business' | 'ecommerce';

const plansByAlias = new Map< string, { plan: SignupPlan; product: string } >();

function registerPlan( plan: SignupPlan, slug: string, monthly: string ) {
	// Every term is kept as the address names it. The pricing page opens at
	// three years, so a plain `premium` is one year picked on purpose.
	for ( const alias of [ plan, slug ] ) {
		plansByAlias.set( alias, { plan, product: alias } );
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
