import { fetchTwoStep } from '@automattic/api-core';
import {
	fetchIsAutomattician,
	queryClient,
	userSettingsQuery,
	webSessionsInfiniteQuery,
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
	loader: async () => {
		const { two_step_enabled } = await queryClient.ensureQueryData( userSettingsQuery() );
		if ( two_step_enabled ) {
			const { two_step_reauthorization_required } = await fetchTwoStep();
			if ( two_step_reauthorization_required ) {
				throw dashboardRedirect( { href: reauthRequiredLink(), reloadDocument: true } );
			}
			await queryClient.ensureInfiniteQueryData( webSessionsInfiniteQuery() );
		}
		return { twoStepEnabled: two_step_enabled };
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'security-sessions' )( { component: d.default } ) )
);
