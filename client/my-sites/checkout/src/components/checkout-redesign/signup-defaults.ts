import { Visibility } from '@automattic/data-stores';
import type { NewSiteParams } from '../../types/payment-processors';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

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

/**
 * How many years a domain picked in the search starts at: as many as the plan
 * in the cart, when that's two or three. Beside a shorter plan it's two.
 */
export function getDomainYears( planMonths: number | string | null | undefined ) {
	return Number( planMonths ) === 36 ? 3 : 2;
}

/**
 * A domain picked in the search, for this many years. The cart lowers it to the
 * most years its ending allows.
 */
export function withRegistrationYears(
	product: MinimalRequestCartProduct,
	years: number
): MinimalRequestCartProduct {
	return { ...product, volume: years };
}

/**
 * A domain picked in the search, marked as this checkout marks its plan. The
 * server goes by the newest item in a cart without a site: with an unmarked
 * domain there, it can't tell that the purchase needs a site, and turns it down.
 */
export function withSignupMarker( product: MinimalRequestCartProduct ): MinimalRequestCartProduct {
	return {
		...product,
		extra: {
			...product.extra,
			sitelessCheckoutType: 'unified',
			isUnifiedSitelessCheckout: true,
		},
	};
}

/**
 * The site made along with the account: "Coming soon", as onboarding sets up
 * its sites. Someone who lands on checkout skips onboarding, and without this
 * the server makes the site itself, public from the start.
 */
export function getSignupSiteParams( title: string ): NewSiteParams {
	return {
		// Empty, so the server picks the address.
		blog_name: '',
		blog_title: title,
		public: Visibility.PublicNotIndexed,
		options: {
			site_creation_flow: 'single-page-signup',
			wpcom_public_coming_soon: 1,
		},
		find_available_url: true,
		validate: false,
	};
}
