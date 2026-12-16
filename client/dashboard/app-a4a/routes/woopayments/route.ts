import {
	activeAgencyQuery,
	agencySitesWithPluginsQuery,
	agencyWooPaymentsDataQuery,
	queryClient,
	tipaltiPayeeQuery,
	wooPaymentsLicensesQuery,
	WOOPAYMENTS_PLUGIN,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/woopayments` – WooPayments revenue share
export const earnWooPaymentsRoute = createRoute( {
	// TODO: replace with a dedicated WooPayments capability when one exists.
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'WooPayments' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'woopayments',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! agency?.id ) {
			return;
		}
		const [ sitesWithPlugins, licenses ] = await Promise.all( [
			queryClient.ensureQueryData(
				agencySitesWithPluginsQuery( agency.id, [ WOOPAYMENTS_PLUGIN ] )
			),
			queryClient.ensureQueryData( wooPaymentsLicensesQuery( agency.id ) ),
		] );
		if ( sitesWithPlugins.length > 0 || licenses.length > 0 ) {
			await Promise.all( [
				queryClient.ensureQueryData( agencyWooPaymentsDataQuery( agency.id ) ),
				queryClient.ensureQueryData( tipaltiPayeeQuery( agency.id ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../../agency/earn/woopayments' ).then( ( d ) =>
		createLazyRoute( 'earn-woopayments' )( { component: d.default } )
	)
);
