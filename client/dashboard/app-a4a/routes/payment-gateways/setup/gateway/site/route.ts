import {
	activeAgencyQuery,
	agencySiteQuery,
	queryClient,
	siteByIdQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	filterGatewayLicenses,
	gatewayLicensesQuery,
	gatewayPluginSitesQuery,
} from '../../../../../../agency/payment-gateways/hooks/use-gateway-sites';
import { isPaymentGatewayId } from '../../../../../../agency/payment-gateways/utils/gateways';
import { dashboardRedirect } from '../../../../../../app/router/redirect';
import { agencyRoute } from '../../../../route';
import type { PaymentGatewayId } from '../../../../../../agency/payment-gateways/types';

/**
 * Rejects `0`, which disables the setup screen's queries and leaves it on skeletons.
 */
function isValidSiteId( siteId: string ): boolean {
	const parsed = Number( siteId );
	return Number.isInteger( parsed ) && parsed > 0;
}

async function isAgencySite( siteId: number, gateway: PaymentGatewayId ): Promise< boolean > {
	const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
	if ( ! agency?.id ) {
		return false;
	}

	const [ licenses, pluginSites ] = await Promise.all( [
		queryClient.ensureQueryData( gatewayLicensesQuery( agency.id, gateway ) ),
		queryClient.ensureQueryData( gatewayPluginSitesQuery( agency.id, gateway ) ),
	] );
	if (
		filterGatewayLicenses( licenses, gateway ).some( ( { blog_id } ) => blog_id === siteId ) ||
		pluginSites.some( ( { blog_id } ) => blog_id === siteId )
	) {
		return true;
	}

	const site = await queryClient.ensureQueryData( siteByIdQuery( siteId ) );
	return !! ( await queryClient.ensureQueryData( agencySiteQuery( site.slug ) ) );
}

// `/payment-gateways/setup/$gateway/$siteId` – install + activate a gateway on a managed site
export const paymentGatewaysSetupRoute = createRoute( {
	// TODO: replace with a dedicated payments capability when one exists.
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'Set up a payment gateway' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'payment-gateways/setup/$gateway/$siteId',
	beforeLoad: ( { params: { gateway, siteId } } ) => {
		if ( ! isPaymentGatewayId( gateway ) || ! isValidSiteId( siteId ) ) {
			throw dashboardRedirect( { to: '/payment-gateways' } );
		}
	},
	loader: async ( { params: { gateway, siteId } } ) => {
		if ( ! ( await isAgencySite( Number( siteId ), gateway as PaymentGatewayId ) ) ) {
			throw dashboardRedirect( { to: '/payment-gateways' } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'payment-gateways-setup' )( { component: d.default } )
	)
);
