import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyAIRoute } from '../route';

export const agencyAIConnectRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Connect external AI assistant' ) } ] } ),
	getParentRoute: () => agencyAIRoute,
	path: 'connect',
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'agency-ai-connect' )( { component: d.default } ) )
);
