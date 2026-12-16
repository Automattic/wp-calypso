import { Visibility } from '@automattic/data-stores';
import type { NewSiteParams } from '../../types/payment-processors';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

// The server uses the last product to decide whether to create a site.
export function getSignupDomain(
	product: MinimalRequestCartProduct,
	planMonths?: number | string | null
): MinimalRequestCartProduct {
	return {
		...product,
		volume: Number( planMonths ) === 36 ? 3 : 2,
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
