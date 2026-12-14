import { createRoute, Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../app/router/redirect';
import { rootRoute } from '../../../app/router/root';

export const pluginsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Plugins' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'plugins',
	component: Outlet,
} );

export const pluginsIndexRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Plugins' ),
			},
		],
	} ),
	getParentRoute: () => pluginsRoute,
	path: '/',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/plugins/manage' } );
	},
} );
