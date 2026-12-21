import { accountRecoveryQuery, queryClient, smsCountryCodesQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securityAccountRecoveryRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account recovery' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/account-recovery',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( accountRecoveryQuery() ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-account-recovery' )( {
			component: d.default,
		} )
	)
);
