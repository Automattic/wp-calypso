import { Visibility } from '@automattic/data-stores';
import type { NewSiteParams } from '../../types/payment-processors';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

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
