import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect, redirectIfTwoStepReauthRequired } from '../../../app/router/redirect';
import { rootRoute } from '../../../app/router/root';

export const meRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'me',
	loader: () => queryClient.ensureQueryData( userSettingsQuery() ),
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'enter' ) {
			await redirectIfTwoStepReauthRequired();
		}
	},
	component: Outlet,
} );

export const meIndexRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: '/',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/account' } );
	},
} );
