import { activeAgencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { parseFromSearch } from '../../../agency/lib/from-search';
import { isAgencyApproved } from '../../../agency/marketplace/is-agency-approved';
import { dashboardRedirect } from '../../../app/router/redirect';
import { agencyRoute } from '../route';

// `/payout-settings` – where and how the agency gets paid. Takes the whole screen around
// the embedded Tipalti form; `from` is the page the Back link returns to.
export const earnPayoutSettingsRoute = createRoute( {
	staticData: {
		// TODO: replace with a top-level `a4a_read_earnings` capability when one exists.
		requiresAgencyCapability: [ 'a4a_read_referrals', 'a4a_read_migrations' ],
		isFullscreen: true,
	},
	head: () => ( { meta: [ { title: __( 'Payout settings' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'payout-settings',
	validateSearch: ( search: Record< string, unknown > ): { from?: string } => ( {
		from: parseFromSearch( search ),
	} ),
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! isAgencyApproved( agency ) ) {
			throw dashboardRedirect( { to: '/overview' } );
		}
	},
} ).lazy( () =>
	import( '../../../agency/earn/payout-settings' ).then( ( d ) =>
		createLazyRoute( 'earn-payout-settings' )( { component: d.default } )
	)
);
