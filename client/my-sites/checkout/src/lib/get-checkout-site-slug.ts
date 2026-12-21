import { isWpcomSitelessCheckoutType } from './is-wpcom-siteless-checkout-type';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

/**
 * Returns the slug of the site a checkout is for: the Jetpack site for a
 * siteless Jetpack checkout, nothing for the siteless checkouts that have no
 * site, and otherwise the host's site slug.
 */
export function getCheckoutSiteSlug( {
	siteSlug,
	sitelessCheckoutType,
	jetpackSiteSlug,
}: {
	siteSlug?: string;
	sitelessCheckoutType?: SitelessCheckoutType;
	jetpackSiteSlug?: string;
} ): string | undefined {
	if ( sitelessCheckoutType === 'jetpack' ) {
		return jetpackSiteSlug;
	}

	// These siteless checkouts have no site, so siteSlug would otherwise fall
	// back to "no-user".
	if (
		sitelessCheckoutType === 'akismet' ||
		sitelessCheckoutType === 'marketplace' ||
		sitelessCheckoutType === 'unified' ||
		isWpcomSitelessCheckoutType( sitelessCheckoutType ) ||
		sitelessCheckoutType === 'wpcom-gift'
	) {
		return undefined;
	}

	return siteSlug;
}
