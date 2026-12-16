import { queryClient, smsCountryCodesQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securityTwoStepAuthRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Two-step authentication' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/two-step-auth',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
} );

export const securityTwoStepAuthIndexRoute = createRoute( {
	getParentRoute: () => securityTwoStepAuthRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-index' )( {
			component: d.default,
		} )
	)
);
