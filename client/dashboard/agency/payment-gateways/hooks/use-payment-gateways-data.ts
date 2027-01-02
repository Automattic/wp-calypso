import { agencyWooPaymentsDataQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { PAYMENT_GATEWAY_IDS } from '../utils/gateways';
import { sortGatewaySites } from '../utils/sites';
import { useGatewaySites } from './use-gateway-sites';
import type { EarningsByGateway, PaymentGatewaysData } from '../types';

/** The stores and earnings of both gateways. */
export function usePaymentGatewaysData( agencyId: number ): PaymentGatewaysData {
	const wooPayments = useGatewaySites( agencyId, 'woopayments' );
	const stripe = useGatewaySites( agencyId, 'stripe' );

	const { data: wooPaymentsEarnings, isLoading: isLoadingEarnings } = useQuery( {
		...agencyWooPaymentsDataQuery( agencyId ),
		enabled: !! agencyId && wooPayments.sites.length > 0,
	} );

	const sites = useMemo(
		() => sortGatewaySites( [ ...wooPayments.sites, ...stripe.sites ] ),
		[ wooPayments.sites, stripe.sites ]
	);

	const earnings = useMemo< EarningsByGateway >(
		// TODO: Add the live Stripe earnings once the endpoint exists. Until then its rows show dashes.
		() => ( { woopayments: wooPaymentsEarnings } ),
		[ wooPaymentsEarnings ]
	);

	return {
		isLoading: wooPayments.isLoading || stripe.isLoading,
		sites,
		connectedGateways: PAYMENT_GATEWAY_IDS.filter( ( id ) =>
			sites.some( ( { gateway } ) => gateway === id )
		),
		earnings,
		isLoadingEarnings,
	};
}
