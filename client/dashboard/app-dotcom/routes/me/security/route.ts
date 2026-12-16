import {
	accountRecoveryQuery,
	connectedApplicationsQuery,
	legacyContactsQuery,
	queryClient,
	sshKeysQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meRoute } from '../route';

export const securityRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Security' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'security',
} );

export const securityIndexRoute = createRoute( {
	getParentRoute: () => securityRoute,
	path: '/',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( accountRecoveryQuery() ),
			queryClient.ensureQueryData( connectedApplicationsQuery() ),
			queryClient.ensureQueryData( sshKeysQuery() ),
			queryClient.ensureQueryData( legacyContactsQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-index' )( {
			component: d.default,
		} )
	)
);
