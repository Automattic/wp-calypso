import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { ensureMcpSettings, agencyAIRoute } from '../route';

export const agencyAIReadRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Read' ) } ] } ),
	getParentRoute: () => agencyAIRoute,
	path: 'read',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'agency-ai-read' )( { component: d.default } ) )
);
