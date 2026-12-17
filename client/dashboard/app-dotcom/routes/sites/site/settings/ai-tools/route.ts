import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../../../app/router/redirect';
import { siteSettingsRoute } from '../route';

/**
 * Returns the current path of a site's AI agents screen, given its path below the former AI tools URL.
 */
export function getSiteAIToolsLegacyRedirectPath( siteSlug: string, subpage?: string ) {
	switch ( subpage ) {
		case 'read':
		case 'write':
			return `/sites/${ siteSlug }/settings/agent-permissions/${ subpage }`;
		case 'setup':
			return `/sites/${ siteSlug }/settings/connect-ai-agent/setup`;
		default:
			return `/sites/${ siteSlug }/settings/wordpress-agent`;
	}
}

export const siteSettingsAIToolsRedirectRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: 'ai-tools',
	beforeLoad: ( { params: { siteSlug }, location } ) => {
		throw dashboardRedirect( {
			to: getSiteAIToolsLegacyRedirectPath( siteSlug ),
			search: true,
			hash: location.hash,
		} );
	},
} );

export const siteSettingsAIToolsSubpageRedirectRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: 'ai-tools/$',
	beforeLoad: ( { params, location } ) => {
		throw dashboardRedirect( {
			to: getSiteAIToolsLegacyRedirectPath( params.siteSlug, params._splat ),
			search: true,
			hash: location.hash,
		} );
	},
} );
