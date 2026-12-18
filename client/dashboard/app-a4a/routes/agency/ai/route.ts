import { activeAgencyQuery, mcpSettingsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../../route';

// Prefetch MCP settings for the screens that read them. The connect screen is
// static, so it intentionally doesn't depend on this request.
export async function ensureMcpSettings() {
	const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
	if ( agency?.id ) {
		await queryClient.ensureQueryData( mcpSettingsQuery( agency.id ) );
	}
}

export const agencyAIRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_learn' },
	head: () => ( { meta: [ { title: __( 'AI and MCP' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'agency/ai',
} );

export const agencyAIIndexRoute = createRoute( {
	getParentRoute: () => agencyAIRoute,
	path: '/',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'agency-ai-index' )( { component: d.default } ) )
);
