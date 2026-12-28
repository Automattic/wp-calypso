import {
	fetchIsAutomattician,
	queryClient,
	userSettingsQuery,
	accountSessionsQuery,
	accountSessionsQueryKey,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { isSupportSession } from '@automattic/calypso-support-session';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	dashboardRedirect,
	redirectIfTwoStepReauthRequired,
} from '../../../../../app/router/redirect';
import { securityRoute } from '../route';

export const isSessionsEnabled = () => isEnabled( 'me/sessions' ) && ! isSupportSession();

export const securitySessionsRoute = createRoute( {
	getParentRoute: () => securityRoute,
	path: 'sessions',
	head: () => ( { meta: [ { title: __( 'Active sessions' ) } ] } ),
	validateSearch: ( { page } ): { page?: number } => ( {
		page: typeof page === 'number' && Number.isSafeInteger( page ) && page > 1 ? page : undefined,
	} ),
	loaderDeps: ( { search } ) => ( { page: search.page ?? 1 } ),
	beforeLoad: async ( { cause } ) => {
		if ( ! isSessionsEnabled() || ! ( await fetchIsAutomattician().catch( () => false ) ) ) {
			throw dashboardRedirect( { to: securityRoute.fullPath, replace: true } );
		}
		if ( cause === 'enter' ) {
			await redirectIfTwoStepReauthRequired();
		}
	},
	loader: async ( { deps: { page } } ) => {
		const { two_step_enabled } = await queryClient.ensureQueryData( userSettingsQuery() );
		if ( ! two_step_enabled ) {
			queryClient.removeQueries( { queryKey: accountSessionsQueryKey } );
			return { twoStepEnabled: false };
		}

		const { totalPages } = await queryClient.ensureQueryData( accountSessionsQuery( page ) );
		if ( page > 1 && page > totalPages ) {
			throw dashboardRedirect( {
				to: '/me/security/sessions',
				search: { page: totalPages > 1 ? totalPages : undefined },
				replace: true,
			} );
		}
		return { twoStepEnabled: true };
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-sessions' )( {
			component: d.default,
			errorComponent: d.SessionsError,
		} )
	)
);
