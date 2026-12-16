import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/dev-tools` – developer tools that help agencies build, test, and demo
export const devToolsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_learn' },
	head: () => ( {
		meta: [
			{
				title: __( 'Developer tools' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'dev-tools',
} ).lazy( () =>
	import( '../../../agency/resources/dev-tools' ).then( ( d ) =>
		createLazyRoute( 'resources-dev-tools' )( {
			component: d.default,
		} )
	)
);
