import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { emailsRoute } from '../route';

export const emailsAddForwarderRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add email forwarder' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'add-forwarder',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-add-forwarder' )( {
			component: d.default,
		} )
	)
);
