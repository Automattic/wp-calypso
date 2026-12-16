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
			return `/sites/${ siteSlug }/settings/ai-agents/permissions/${ subpage }`;
		case 'setup':
			return `/sites/${ siteSlug }/settings/ai-agents/connect/setup`;
		default:
			return `/sites/${ siteSlug }/settings/ai-agents/wordpress-agent`;
	}
}

export const siteSettingsAIToolsRedirectRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: 'ai-tools',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: getSiteAIToolsLegacyRedirectPath( siteSlug ) } );
	},
} );

export const siteSettingsAIToolsSubpageRedirectRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: 'ai-tools/$',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( {
			to: getSiteAIToolsLegacyRedirectPath( params.siteSlug, params._splat ),
		} );
	},
} );
