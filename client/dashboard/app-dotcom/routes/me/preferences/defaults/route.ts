import { queryClient, rawUserPreferencesQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesRoute } from '../route';

export const preferencesDefaultsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account defaults' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'defaults',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-defaults' )( {
			component: d.default,
		} )
	)
);
