import {
	activeAgencyQuery,
	agencySiteQuery,
	agencySitesWithPluginsQuery,
	queryClient,
	siteByIdQuery,
	wooPaymentsLicensesQuery,
	WOOPAYMENTS_PLUGIN,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { agencyRoute } from '../../../route';

/**
 * Rejects `0`, which disables the setup screen's queries and leaves it on skeletons.
 */
function parseSiteIdParam( siteId: string ): number | null {
	const parsed = Number( siteId );
	return Number.isInteger( parsed ) && parsed > 0 ? parsed : null;
}

async function isAgencyWooPaymentsSite( siteId: number ): Promise< boolean > {
	const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
	if ( ! agency?.id ) {
		return false;
	}

	const [ licenses, sitesWithPlugins ] = await Promise.all( [
		queryClient.ensureQueryData( wooPaymentsLicensesQuery( agency.id ) ),
		queryClient.ensureQueryData( agencySitesWithPluginsQuery( agency.id, [ WOOPAYMENTS_PLUGIN ] ) ),
	] );
	if (
		licenses.some( ( license ) => license.blog_id === siteId ) ||
		sitesWithPlugins.some( ( site ) => site.blog_id === siteId )
	) {
		return true;
	}

	const site = await queryClient.ensureQueryData( siteByIdQuery( siteId ) );
	const agencySite = await queryClient.ensureQueryData( agencySiteQuery( site.slug ) );
	return !! agencySite;
}

// `/woopayments/setup/$siteId` – install + activate WooPayments on a managed site
export const earnWooPaymentsSetupRoute = createRoute( {
	// TODO: replace with a dedicated WooPayments capability when one exists.
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'Set up WooPayments' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'woopayments/setup/$siteId',
	beforeLoad: ( { params: { siteId } } ) => {
		if ( parseSiteIdParam( siteId ) === null ) {
			throw dashboardRedirect( { to: '/woopayments' } );
		}
	},
	loader: async ( { params: { siteId } } ) => {
		if ( ! ( await isAgencyWooPaymentsSite( Number( siteId ) ) ) ) {
			throw dashboardRedirect( { to: '/woopayments' } );
		}
	},
} ).lazy( () =>
	import( '../../../../../agency/earn/woopayments/setup' ).then( ( d ) =>
		createLazyRoute( 'earn-woopayments-setup' )( { component: d.default } )
	)
);
