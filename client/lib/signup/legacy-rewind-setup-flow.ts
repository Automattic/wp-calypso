/**
 * The retired `/start/rewind-setup` flow redirects to Settings → Jetpack, where credentials are
 * now added. wpcom emails still link to the flow.
 */
export const LEGACY_REWIND_SETUP_FLOW = 'rewind-setup';

/**
 * Settings → Jetpack for a site, or the site picker for it without one.
 * @param siteSlug The site to add credentials to.
 */
export function getRewindSetupRedirect( siteSlug?: unknown ): string {
	return typeof siteSlug === 'string' && siteSlug
		? `/settings/jetpack/${ siteSlug }`
		: '/settings/jetpack';
}
