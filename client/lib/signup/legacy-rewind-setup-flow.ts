/**
 * The retired `/start/rewind-setup` flow redirects to Settings → Jetpack, where credentials are
 * now added. wpcom emails still link to the flow.
 */
export const LEGACY_REWIND_SETUP_FLOW = 'rewind-setup';

/**
 * Settings → Jetpack for a site, or the site picker for it without one. The ID comes first
 * because a link's slug goes stale when the site changes its address.
 * @param query The legacy link's query, which may have `siteId` and `siteSlug`.
 */
export function getRewindSetupRedirect( query?: Record< string, unknown > ): string {
	const { siteId, siteSlug } = query ?? {};

	if ( typeof siteId === 'string' && /^\d+$/.test( siteId ) ) {
		return `/settings/jetpack/${ siteId }`;
	}

	return typeof siteSlug === 'string' && siteSlug
		? `/settings/jetpack/${ siteSlug }`
		: '/settings/jetpack';
}
