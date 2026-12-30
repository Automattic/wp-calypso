import type { Site } from '@automattic/api-core';

export function isSelfHostedJetpackConnected( site: Site ) {
	return site.jetpack_connection && ! site.is_wpcom_atomic;
}

export function isP2( site: Site ) {
	return !! site.options?.p2_hub_blog_id || site.options?.is_wpforteams_site;
}

export function isSimple( site: Site ) {
	return ! site.jetpack && ! site.is_wpcom_atomic;
}

/**
 * Whether a site could be one a funnel built before its owner paid: on Atomic and on the Free plan.
 * Only those sites ask the server, which for nearly every user is none.
 * @param site The site to check.
 * @returns Whether the site is worth asking about.
 */
export function couldBeUnpaidFunnelSite( site: Site ): boolean {
	return !! site.is_wpcom_atomic && !! site.plan?.is_free;
}

export function isStagingSite( site: Site ) {
	return site.is_wpcom_staging_site;
}

export function usesWpAdminInterface( site: Site ) {
	return (
		( site.jetpack && ! site.is_wpcom_atomic ) || site.options?.wpcom_admin_interface === 'wp-admin'
	);
}
