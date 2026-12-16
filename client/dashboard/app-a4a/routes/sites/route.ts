import {
	activeAgencyQuery,
	agencyPendingSitesQuery,
	queryClient,
	rawUserPreferencesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/sites` – agency-managed sites
export const agencySitesRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_managed_sites' },
	head: () => ( {
		meta: [ { title: __( 'Sites' ) } ],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'sites',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		await Promise.all( [
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			// The header counts the licenses waiting to be set up, so settle it
			// before the first paint rather than letting the line pop in.
			agency
				? queryClient
						.ensureQueryData( agencyPendingSitesQuery( agency.id ) )
						.catch( () => undefined )
				: undefined,
		] );
	},
} ).lazy( () =>
	import( '../../../agency/sites' ).then( ( d ) =>
		createLazyRoute( 'agency-sites' )( {
			component: d.default,
		} )
	)
);
