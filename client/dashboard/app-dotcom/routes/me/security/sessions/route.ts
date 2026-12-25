import { fetchTwoStep } from '@automattic/api-core';
import {
	fetchIsAutomattician,
	queryClient,
	userSettingsQuery,
	webSessionsQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { isSupportSession } from '@automattic/calypso-support-session';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { reauthRequiredLink } from '../../../../../utils/link';
import { securityRoute } from '../route';

export const isSessionsEnabled = () => isEnabled( 'me/sessions' ) && ! isSupportSession();

export const securitySessionsRoute = createRoute( {
	getParentRoute: () => securityRoute,
	path: 'sessions',
	head: () => ( { meta: [ { title: __( 'Active sessions' ) } ] } ),
	beforeLoad: async () => {
		if ( ! isSessionsEnabled() || ! ( await fetchIsAutomattician() ) ) {
			throw dashboardRedirect( { to: '/me/security', replace: true } );
		}
	},
	validateSearch: ( { page } ): { page?: number } => ( {
		page: typeof page === 'number' && Number.isSafeInteger( page ) && page > 1 ? page : undefined,
	} ),
	loaderDeps: ( { search } ) => ( { page: search.page ?? 1 } ),
	loader: async ( { deps: { page } } ) => {
		const { two_step_enabled } = await queryClient.ensureQueryData( userSettingsQuery() );
		if ( two_step_enabled ) {
			const { two_step_reauthorization_required } = await fetchTwoStep();
			if ( two_step_reauthorization_required ) {
				throw dashboardRedirect( { href: reauthRequiredLink(), reloadDocument: true } );
			}
			const { totalPages } = await queryClient.ensureQueryData( webSessionsQuery( page ) );
			if ( page > 1 && page > totalPages ) {
				throw dashboardRedirect( {
					to: '/me/security/sessions',
					search: { page: totalPages > 1 ? totalPages : undefined },
					replace: true,
				} );
			}
		}
		return { twoStepEnabled: two_step_enabled };
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'security-sessions' )( { component: d.default } ) )
);
