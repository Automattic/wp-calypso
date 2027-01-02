import type { Site, WooPaymentsData } from '@automattic/api-core';

export type PaymentGatewayId = 'woopayments' | 'stripe';

/** One gateway on one store. A store that runs both gateways has one of these for each. */
export interface GatewaySite {
	blogId: number;
	siteUrl: string;
	/** Empty until the gateway is installed, then `active` or `disconnected`. */
	state: string;
	gateway: PaymentGatewayId;
}

/** A site the agency can add a gateway to. */
export interface ManagedSite {
	blogId: number;
	siteUrl: string;
}

/** Stripe earnings follow the WooPayments payload, plus the hosting credits only Stripe earns. */
export type GatewayEarnings = WooPaymentsData & { hosting_credits?: number };

export type EarningsByGateway = Partial< Record< PaymentGatewayId, GatewayEarnings > >;

export interface PaymentGatewaysData {
	isLoading: boolean;
	sites: GatewaySite[];
	/** The gateways the agency has on at least one store. */
	connectedGateways: PaymentGatewayId[];
	earnings: EarningsByGateway;
	isLoadingEarnings: boolean;
}

export interface GatewaySiteSetup {
	site: Pick< Site, 'ID' | 'URL' > | undefined;
	isLoading: boolean;
	isGatewayActive: boolean;
	/** The other gateways already active on the store. */
	otherActiveGateways: PaymentGatewayId[];
	/** Another Stripe plugin is active, so checkout would show two Stripe forms. */
	hasThirdPartyStripePlugin: boolean;
	installAndActivate: () => Promise< void >;
	isInstalling: boolean;
}
