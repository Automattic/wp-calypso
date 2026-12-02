import {
	rawUserPreferencesQuery,
	jetpackSiteUrlsQuery,
	queryClient,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { createRootRouteWithContext, redirect } from '@tanstack/react-router';
import { wpcomLink } from '../../utils/link';
import { redirectToLogin } from '../auth';
import Root from '../root';
import NotFoundRoot from '../root/error';
import type { AppConfig } from '../context';
import type { User } from '@automattic/api-core';

const OLDEST_ELIGIBLE_USER: number = config( 'dashboard_opt_in_oldest_eligible_user' ); // Cut-off on 22 December 2025

export type RootRouterContext = {
	config: AppConfig;
	user: User | null;
};

export const rootRoute = createRootRouteWithContext< RootRouterContext >()( {
	component: Root,
	notFoundComponent: NotFoundRoot,
	beforeLoad: async ( { cause, context, matches } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		if ( cause === 'enter' ) {
			// We are priming the query cache with Jetpack URLs so we can detect "site collisions" (i.e. two sites have the same slug)
			queryClient.prefetchQuery( jetpackSiteUrlsQuery() );
		}

		// Check if any matched route allows unauthenticated access.
		const requiresLoggedIn = matches.some( ( m ) => ! m.staticData?.allowLoggedOut );

		if ( ! context.user && requiresLoggedIn ) {
			redirectToLogin();
			// Halt the router while the browser navigates away.
			await new Promise( () => {} );
		}

		// Opt-in check (only applies to authenticated users).
		if ( context.user && context.config.optIn ) {
			if ( context.user.ID > OLDEST_ELIGIBLE_USER ) {
				const userPreference = await queryClient.ensureQueryData( rawUserPreferencesQuery() );
				const optIn = userPreference[ 'hosting-dashboard-opt-in' ];
				if ( optIn?.value !== 'opt-in' && optIn?.value !== 'forced-opt-in' ) {
					throw redirect( { href: wpcomLink( '/' ), replace: true } );
				}
			}
		}
	},
} );
