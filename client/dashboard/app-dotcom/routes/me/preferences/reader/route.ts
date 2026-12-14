import { queryClient, rawUserPreferencesQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesRoute } from '../route';

export const preferencesReaderRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Reader' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'reader',
	loader: async () => {
		await queryClient.ensureQueryData( rawUserPreferencesQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-reader' )( {
			component: d.default,
		} )
	)
);
