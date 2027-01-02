import config from '@automattic/calypso-config';
import { isAllowedRedirectUrl } from '@automattic/calypso-url';
import { getLanguageSlugs } from '@automattic/i18n-utils';
import { useMemo } from 'react';
import { dashboardOrigins } from 'calypso/dashboard/utils/link';
import { getUrlOnOrigins } from 'calypso/dashboard/utils/url';
import {
	STUDIO_DEFAULT_BACK_URL,
	STUDIO_WEB_HOSTS,
	STUDIO_WEB_ORIGINS,
} from 'calypso/lib/studio/checkout-urls';
import { getStudioCheckoutParams } from 'calypso/my-sites/checkout/studio-return/round-trip';
import { useSelector } from 'calypso/state';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import { getSiteId } from 'calypso/state/sites/selectors';
// Not from the folder's index: the masterbar loads this file, and would load all of the redesign with it.
import {
	CHECKOUT_REDESIGN_QUERY_ARG,
	isVariantFlagOn,
} from './src/components/checkout-redesign/variant';
import { isJetpackNotAtomicSite, useCheckoutSite } from './src/hooks/use-checkout-site';
import {
	CERTIFICATION_SITE_HOSTS,
	CERTIFICATION_SITE_ORIGINS,
} from './src/lib/certification-site-urls';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

const getAllowedHosts = ( siteSlug?: string ): string[] => {
	const hostname = config< string >( 'hostname' );
	const basicHosts: string[] = [
		'akismet.com',
		'jetpack.com',
		'jetpack.cloud.localhost',
		'cloud.jetpack.com',
		...STUDIO_WEB_HOSTS,
		...CERTIFICATION_SITE_HOSTS,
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
		sitelessCheckoutType: SitelessCheckoutType | null | undefined;
	}
): string | undefined => {
	const queryArgs = useSelector( getInitialQueryArguments ) ?? {};
	const backUrlArg = queryArgs[ queryArgName ];
	const backUrl = typeof backUrlArg === 'string' ? backUrlArg : undefined;
	// Domain signup's address names no products, so a link opened without its search needs a way there.
	const isDomainSignup =
		sitelessCheckoutType === 'domainonly' &&
		queryArgs[ CHECKOUT_REDESIGN_QUERY_ARG ] === 'signup' &&
		isVariantFlagOn( 'single_page_signup_domains' );
	const selectedSiteId = useSelector( ( state ) => siteId ?? getSiteId( state, siteSlug ?? null ) );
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
			if ( isDomainSignup ) {
				return `${ window.location.origin }/start/domain/domain-only`;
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
		if ( isDomainSignup ) {
			// The picks are kept for this origin, and Calypso Live's isn't the configured one.
			allowedHosts.push( window.location.hostname );
		}

		if ( isAllowedRedirectUrl( backUrl, allowedHosts ) ) {
			return backUrl;
		}

		return undefined;
	}, [ backUrl, queryArgName, jetpackSite, siteSlug, sitelessCheckoutType, isDomainSignup ] );
};

export default useValidCheckoutBackUrl;

/**
 * Returns the absolute `cancel_to` URL when checkout may send the buyer there.
 */
export function getAllowedCancelToUrl( cancelTo: string ): string | undefined {
	return getUrlOnOrigins(
		cancelTo,
		[
			window.location.origin,
			...dashboardOrigins(),
			...jetpackCloudOrigins( cancelTo ),
			...STUDIO_WEB_ORIGINS,
			...CERTIFICATION_SITE_ORIGINS,
		],
		window.location.href
	);
}

/**
 * Jetpack Cloud sends its purchases pages here for renewals and upgrades, and
 * `cancel_to` points back at them. The local host takes any port, since its dev
 * server needn't share this one's (`start-jetpack-cloud-p` runs on 3001).
 */
function jetpackCloudOrigins( url: string ) {
	let port = '';
	try {
		port = new URL( url ).port;
	} catch {}
	return [ 'https://cloud.jetpack.com', `http://jetpack.cloud.localhost${ port && `:${ port }` }` ];
}
