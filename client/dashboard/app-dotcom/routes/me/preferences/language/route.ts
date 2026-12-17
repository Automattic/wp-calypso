import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesRoute } from '../route';

export const preferencesLanguageRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Language' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'language',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-language' )( {
			component: d.default,
		} )
	)
);
