import {
	activeAgencyQuery,
	agencyWooPaymentsDataQuery,
	queryClient,
	tipaltiPayeeQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	filterGatewayLicenses,
	gatewayLicensesQuery,
	gatewayPluginSitesQuery,
} from '../../../agency/payment-gateways/hooks/use-gateway-sites';
import { PAYMENT_GATEWAY_IDS } from '../../../agency/payment-gateways/utils/gateways';
import { agencyRoute } from '../route';
import type { PaymentGatewayId } from '../../../agency/payment-gateways/types';

/** Whether any store has the gateway. */
async function hasGatewaySites( agencyId: number, gateway: PaymentGatewayId ): Promise< boolean > {
	const [ licenses, pluginSites ] = await Promise.all( [
		queryClient.ensureQueryData( gatewayLicensesQuery( agencyId, gateway ) ),
		queryClient.ensureQueryData( gatewayPluginSitesQuery( agencyId, gateway ) ),
	] );
	return filterGatewayLicenses( licenses, gateway ).length > 0 || pluginSites.length > 0;
}

// `/payment-gateways` – revenue share from WooPayments and Stripe
export const paymentGatewaysRoute = createRoute( {
	// TODO: replace with a dedicated payments capability when one exists.
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'Payment gateways' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'payment-gateways',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! agency?.id ) {
			return;
		}
		const [ hasWooPayments, hasStripe ] = await Promise.all(
			PAYMENT_GATEWAY_IDS.map( ( gateway ) => hasGatewaySites( agency.id, gateway ) )
		);
		await Promise.all( [
			hasWooPayments && queryClient.ensureQueryData( agencyWooPaymentsDataQuery( agency.id ) ),
			( hasWooPayments || hasStripe ) &&
				queryClient.ensureQueryData( tipaltiPayeeQuery( agency.id ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'payment-gateways' )( { component: d.default } ) )
);
