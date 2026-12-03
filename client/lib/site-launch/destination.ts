import { isURL } from '@wordpress/url';
import { dashboardOrigins } from 'calypso/dashboard/utils/link';
import { isRelativeUrl } from 'calypso/dashboard/utils/url';
import { addQueryArgs, pathToUrl } from 'calypso/lib/url';
import type { DashboardType } from 'calypso/dashboard/app/types';

export interface LaunchParams {
	siteSlug: string;
	// The loaded site's URL. A `back_to` or `redirect_to` on its host is followed.
	siteUrl?: string | null;
	backTo?: string | null;
	redirectTo?: string | null;
	ref?: string | null;
	coupon?: string | null;
	dashboard?: string | null;
	// Purchase attribution, such as what built a preview site: checkout reads it from its own URL as
	// `source`. The launch flow's own `source` names where the launch started, so it isn't this.
	checkoutSource?: string | null;
	// Offer only paid plans, for a site that can't launch on Free, such as a preview site.
	hideFreePlan?: boolean;
}

const DASHBOARDS: DashboardType[] = [ 'a4a', 'dotcom' ];

function getOrigin( url: string ) {
	try {
		return new URL( url ).origin;
	} catch {
		return null;
	}
}

/**
 * Whether `url` points at the site being launched, e.g. the wp-admin screen the launch started
 * from. The host comes from the loaded site rather than from the query, so the query can't name an
 * arbitrary host.
 */
function isOnSiteHost( url: string, siteUrl: string | null | undefined ) {
	if ( ! siteUrl ) {
		return false;
	}

	try {
		const target = new URL( url );

		return target.protocol === 'https:' && target.host === new URL( siteUrl ).host;
	} catch {
		return false;
	}
}

const RELATIVE_BASE = 'https://relative.invalid';

/**
 * A relative URL as the path it resolves to on this origin, or null when it leaves it. Resolving
 * first matters: `/..//evil.example` reads as a path, but normalizes to `//evil.example`, which a
 * browser treats as another host.
 */
function getSafeRelativeUrl( url: string ) {
	try {
		const { origin, pathname, search, hash } = new URL( url, RELATIVE_BASE );

		if ( origin !== RELATIVE_BASE || pathname.startsWith( '//' ) ) {
			return null;
		}

		return `${ pathname }${ search }${ hash }`;
	} catch {
		return null;
	}
}

// The query can point anywhere, so only same-origin paths, the dashboards and the launched site are
// followed.
export function getSafeUrl( url: string | null | undefined, siteUrl?: string | null ) {
	if ( ! url ) {
		return null;
	}

	if ( isRelativeUrl( url ) ) {
		return getSafeRelativeUrl( url );
	}

	if ( dashboardOrigins().includes( getOrigin( url ) ?? '' ) || isOnSiteHost( url, siteUrl ) ) {
		return url;
	}

	return null;
}

// The wp-admin screen a launch started from, as named by its `ref`.
function getWpAdminLaunchUrl( { siteSlug, ref }: LaunchParams ) {
	const trimmedRef = ref?.trim() ?? '';

	if ( trimmedRef !== 'wp-admin' && ! trimmedRef.startsWith( 'wp-admin/' ) ) {
		return null;
	}

	return `https://${ siteSlug }/${ trimmedRef }`;
}

function getHost( url: string | null | undefined ) {
	try {
		return url ? new URL( url ).host : null;
	} catch {
		return null;
	}
}

/**
 * The launched site's wp-admin Dashboard, which opens the launch celebration when asked to.
 */
export function getLaunchDashboardUrl(
	{ siteSlug, siteUrl }: Pick< LaunchParams, 'siteSlug' | 'siteUrl' >,
	{ celebrate = true }: { celebrate?: boolean } = {}
): string {
	const url = `https://${ getHost( siteUrl ) ?? siteSlug }/wp-admin/`;

	return celebrate ? addQueryArgs( { 'celebrate-launch': 'true' }, url ) : url;
}

/**
 * Where the user came from before entering the launch flow, or else the site's Dashboard, without
 * the arguments that celebrate a successful launch. Use this when the launch did not happen.
 */
export function getLaunchReturnUrl( params: LaunchParams ): string {
	return (
		getSafeUrl( params.backTo, params.siteUrl ) ||
		getWpAdminLaunchUrl( params ) ||
		// `siteSlug` comes from the query: only a loaded site vouches for the host.
		( params.siteUrl ? getLaunchDashboardUrl( params, { celebrate: false } ) : '/sites' )
	);
}

/**
 * Where a successful launch lands: a dashboard page that sent the user here celebrates there, and
 * every other launch celebrates on the site's wp-admin Dashboard.
 */
export function getLaunchDestination( params: LaunchParams ): string {
	// `redirect_to` lands the user somewhere other than where they came from once the site is live,
	// so `back_to` is free to keep meaning "the page the Back button returns to".
	const url =
		getSafeUrl( params.redirectTo, params.siteUrl ) ||
		getWpAdminLaunchUrl( params ) ||
		getSafeUrl( params.backTo, params.siteUrl );

	if ( url && dashboardOrigins().includes( getOrigin( url ) ?? '' ) ) {
		return addQueryArgs( { celebrateLaunch: 'true' }, url );
	}

	return getLaunchDashboardUrl( params );
}

/**
 * The checkout a launch ends on. Paying lands on `destination`, the launch destination unless given
 * another. Leaving checkout returns to the launch destination, or, when WordPress.com refused to
 * launch the site until its plan is paid, to where the user came from, with nothing to celebrate.
 */
export function getLaunchCheckoutUrl(
	params: LaunchParams,
	destination: string = getLaunchDestination( params ),
	{ launched = true }: { launched?: boolean } = {}
): string {
	const leaveUrl = launched ? getLaunchDestination( params ) : getLaunchReturnUrl( params );
	const backUrl = isURL( leaveUrl ) ? leaveUrl : pathToUrl( leaveUrl );
	const dashboard = DASHBOARDS.find( ( type ) => type === params.dashboard );

	return addQueryArgs(
		{
			signup: 1,
			ref: params.ref ?? undefined,
			...( params.coupon && { coupon: params.coupon } ),
			...( params.checkoutSource && { source: params.checkoutSource } ),
			checkoutBackUrl: addQueryArgs(
				{ skippedCheckout: 1, ...( launched && { celebrateLaunch: 'true' } ) },
				backUrl
			),
			redirect_to: destination,
			...( dashboard && { dashboard } ),
		},
		`/checkout/${ params.siteSlug }`
	);
}
