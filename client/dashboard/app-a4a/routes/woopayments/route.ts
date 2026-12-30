import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../app/router/redirect';
import { agencyRoute } from '../route';

// WooPayments used to have a page of its own at `/woopayments`. Links that open its site
// picker open the one for WooPayments on the shared page.
export const wooPaymentsLegacyRedirectRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	getParentRoute: () => agencyRoute,
	path: 'woopayments',
	beforeLoad: ( { search } ) => {
		const opensPicker =
			String( ( search as Record< string, unknown > )[ 'add-woopayments-to-site' ] ) === 'true';
		throw dashboardRedirect( {
			to: '/payment-gateways',
			search: opensPicker ? { 'add-gateway': 'woopayments' } : {},
		} );
	},
} );

export const wooPaymentsSetupLegacyRedirectRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	getParentRoute: () => agencyRoute,
	path: 'woopayments/setup/$siteId',
	beforeLoad: ( { params: { siteId } } ) => {
		throw dashboardRedirect( {
			to: '/payment-gateways/setup/$gateway/$siteId',
			params: { gateway: 'woopayments', siteId },
		} );
	},
} );
