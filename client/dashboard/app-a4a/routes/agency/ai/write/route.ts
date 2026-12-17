import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { ensureMcpSettings, agencyAIRoute } from '../route';

export const agencyAIWriteRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Write' ) } ] } ),
	getParentRoute: () => agencyAIRoute,
	path: 'write',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'agency-ai-write' )( { component: d.default } ) )
);
