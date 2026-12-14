import { queryClient, sshKeysQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securitySshKeyRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'SSH keys' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	loader: () => queryClient.ensureQueryData( sshKeysQuery() ),
	path: '/ssh-key',
	validateSearch: ( search ): { back_to?: 'site-settings-sftp-ssh' } => {
		return {
			back_to: search.back_to === 'site-settings-sftp-ssh' ? 'site-settings-sftp-ssh' : undefined,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-ssh-key' )( {
			component: d.default,
		} )
	)
);
