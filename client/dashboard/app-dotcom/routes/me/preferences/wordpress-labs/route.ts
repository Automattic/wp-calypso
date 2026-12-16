import { queryClient, rawUserPreferencesQuery, sitesQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { preferencesRoute } from '../route';

export const preferencesWordPressLabsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Labs' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'wordpress-labs',
	beforeLoad: async () => {
		if ( ! isEnabled( 'wordpress-labs' ) ) {
			throw dashboardRedirect( { to: '/me/preferences', replace: true } );
		}
	},
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			queryClient.prefetchQuery( sitesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-wordpress-labs' )( {
			component: d.default,
		} )
	)
);
