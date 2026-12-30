import stripeLogo from '../../images/stripe.svg';
import wooPaymentsLogo from '../../images/woopayments.svg';
import {
	WOOCOMMERCE_PAYMENTS_PLUGIN,
	WOOCOMMERCE_PAYMENTS_PLUGIN_SLUG,
} from '../../woopayments/constants';
import { getSiteSetupUrl } from '../../woopayments/utils/site-setup-url';
import { STRIPE_PLUGIN, STRIPE_PLUGIN_SLUG } from '../constants';
import type { PaymentGatewayId } from '../types';

interface PaymentGateway {
	name: string;
	logo: string;
	/** The plugin file path, as the plugins REST resource names it. */
	plugin: string;
	/** The WordPress.org directory slug. */
	pluginSlug: string;
	/** What finds the plugin in the store's Add Plugins search. */
	searchTerm: string;
	/** Where the agency connects the gateway on the store. */
	getSetupUrl: ( siteUrl: string ) => string;
}

// In display order: WooPayments is the one we recommend for stores that can use it.
export const PAYMENT_GATEWAY_IDS: readonly PaymentGatewayId[] = [ 'woopayments', 'stripe' ];

export const PAYMENT_GATEWAYS: Record< PaymentGatewayId, PaymentGateway > = {
	woopayments: {
		name: 'WooPayments',
		logo: wooPaymentsLogo,
		plugin: WOOCOMMERCE_PAYMENTS_PLUGIN,
		pluginSlug: WOOCOMMERCE_PAYMENTS_PLUGIN_SLUG,
		searchTerm: 'woopayments',
		getSetupUrl: getSiteSetupUrl,
	},
	stripe: {
		name: 'Stripe',
		logo: stripeLogo,
		plugin: STRIPE_PLUGIN,
		pluginSlug: STRIPE_PLUGIN_SLUG,
		searchTerm: STRIPE_PLUGIN_SLUG,
		getSetupUrl: ( siteUrl ) =>
			`${ siteUrl }/wp-admin/admin.php?page=wc-settings&tab=checkout&section=stripe`,
	},
};

export function isPaymentGatewayId( value: unknown ): value is PaymentGatewayId {
	return PAYMENT_GATEWAY_IDS.includes( value as PaymentGatewayId );
}

export const getPluginInstallUrl = ( siteUrl: string, gateway: PaymentGatewayId ) =>
	`${ siteUrl }/wp-admin/plugin-install.php?s=${ PAYMENT_GATEWAYS[ gateway ].searchTerm }&tab=search&type=term`;
