import config from '@automattic/calypso-config';
import { isAllowedRedirectUrl } from '@automattic/calypso-url';
import { getLanguageSlugs } from '@automattic/i18n-utils';
import { useMemo } from 'react';
import { STUDIO_DEFAULT_BACK_URL, STUDIO_WEB_HOSTS } from 'calypso/lib/studio/checkout-urls';
import { getStudioCheckoutParams } from 'calypso/my-sites/checkout/studio-return/round-trip';
import { useSelector } from 'calypso/state';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import { getSiteId } from 'calypso/state/sites/selectors';
import { getAllowedCancelToUrl } from '../lib/leave-checkout';
import { isJetpackNotAtomicSite, useCheckoutSite } from './use-checkout-site';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

const getAllowedHosts = ( siteSlug?: string ): string[] => {
	const hostname = config< string >( 'hostname' );
	const basicHosts: string[] = [
		'akismet.com',
		'jetpack.com',
		'jetpack.cloud.localhost',
		'cloud.jetpack.com',
		...STUDIO_WEB_HOSTS,
		...( hostname ? [ hostname ] : [] ),
		...( siteSlug ? [ siteSlug.includes( '::' ) ? siteSlug.split( '::' )[ 0 ] : siteSlug ] : [] ),
	];

	const languageSpecificJetpackHosts = getLanguageSlugs().map(
		( lang: string ) => `${ lang }.jetpack.com`
	);

	return basicHosts.concat( languageSpecificJetpackHosts );
};

const useValidCheckoutBackUrl = (
	siteSlug: string | undefined,
	{
		siteId,
		queryArgName = 'checkoutBackUrl',
		sitelessCheckoutType,
	}: {
		siteId?: number;
		queryArgName?: string;
		/** From `useCheckoutSitelessType()`, or the host's own value outside `CheckoutHostProvider`. */
		sitelessCheckoutType: SitelessCheckoutType | null | undefined;
	}
): string | undefined => {
	const queryArgs = useSelector( getInitialQueryArguments ) ?? {};
	const backUrl = queryArgs[ queryArgName ] as string | undefined;
	const selectedSiteId = useSelector(
		( state ) => siteId ?? getSiteId( state, siteSlug as string | null )
	);
	const { data: site } = useCheckoutSite( selectedSiteId );
	const jetpackSite = isJetpackNotAtomicSite( site );

	return useMemo( () => {
		if ( ! backUrl ) {
			if ( queryArgName !== 'checkoutBackUrl' ) {
				return undefined;
			}
			// For akismet specific checkout, if navigated with direct link
			// We shouldn't be navigated to `start\domain` but to `akismet\plans`
			if ( ! siteSlug && sitelessCheckoutType === 'akismet' ) {
				return 'https://akismet.com/pricing';
			}
			// `leaveCheckout` prefers a back URL to `cancel_to`, so the Studio default must not
			// hide a `cancel_to` it would follow, such as the desktop app's own cancel target.
			const searchParams = new URLSearchParams( window.location.search );
			const cancelTo = searchParams.get( 'cancel_to' );
			if (
				sitelessCheckoutType === 'studio' &&
				! ( cancelTo && getAllowedCancelToUrl( cancelTo ) ) &&
				! getStudioCheckoutParams( Object.fromEntries( searchParams ) )
			) {
				return STUDIO_DEFAULT_BACK_URL;
			}
			// For Jetpack specific checkout, if navigated with direct link
			// We should redirect to the jetpack pricing page
			if ( jetpackSite ) {
				return 'https://cloud.jetpack.com/pricing/' + ( siteSlug || '' );
			}
			return undefined;
		}

		const allowedHosts = getAllowedHosts( siteSlug );

		if ( isAllowedRedirectUrl( backUrl, allowedHosts ) ) {
			return backUrl;
		}

		return undefined;
	}, [ backUrl, queryArgName, jetpackSite, siteSlug, sitelessCheckoutType ] );
};

export default useValidCheckoutBackUrl;
