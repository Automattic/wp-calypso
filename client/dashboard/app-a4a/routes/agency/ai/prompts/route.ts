import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyAIRoute } from '../route';

export const agencyAIPromptsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Starter prompts' ) } ] } ),
	getParentRoute: () => agencyAIRoute,
	path: 'prompts',
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'agency-ai-prompts' )( { component: d.default } ) )
);
