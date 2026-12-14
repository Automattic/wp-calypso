import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityTwoStepAuthRoute } from '../route';

export const securityTwoStepAuthBackupCodesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Backup codes' ),
			},
		],
	} ),
	getParentRoute: () => securityTwoStepAuthRoute,
	path: '/backup-codes',
	loader: () => queryClient.ensureQueryData( userSettingsQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-backup-codes' )( {
			component: d.default,
		} )
	)
);
