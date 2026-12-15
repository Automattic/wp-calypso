import {
	queryClient,
	rawUserPreferencesQuery,
	readTeamsQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meRoute } from '../route';

export const preferencesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Preferences' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'preferences',
} );

export const preferencesIndexRoute = createRoute( {
	getParentRoute: () => preferencesRoute,
	path: '/',
	loader: async ( { context } ) => {
		if ( context.config.supports.reader ) {
			queryClient.prefetchQuery( readTeamsQuery() );
		}
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-index' )( {
			component: d.default,
		} )
	)
);
