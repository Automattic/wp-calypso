import { agencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute } from '@tanstack/react-router';
import { redirectAsNotAllowed } from '../../../app/router/redirect';
import { rootRoute } from '../../../app/router/root';

// `/client` – parent route that guards every agency-client route (blocks agency users).
export const agencyClientRoute = createRoute( {
	getParentRoute: () => rootRoute,
	path: 'client',
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return; // Don't redirect on hover/intent preloads.
		}

		const agency = await queryClient.ensureQueryData( agencyQuery() );
		if ( ! agency.isClientUser ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}
	},
} );
