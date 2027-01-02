import type { GatewaySite, ManagedSite, PaymentGatewayId } from '../types';

// Stores with setup to finish come first, then active ones, then disconnected ones.
const STATE_ORDER: Record< string, number > = { '': 0, active: 1, disconnected: 2 };

const getStateOrder = ( { state }: GatewaySite ) => STATE_ORDER[ state ] ?? 3;

export const sortGatewaySites = ( sites: GatewaySite[] ) =>
	[ ...sites ].sort(
		( a, b ) => getStateOrder( a ) - getStateOrder( b ) || a.siteUrl.localeCompare( b.siteUrl )
	);

export const getSiteGateways = ( sites: GatewaySite[], blogId: number ): PaymentGatewayId[] =>
	sites.filter( ( site ) => site.blogId === blogId ).map( ( { gateway } ) => gateway );

/** The sites that don’t have the gateway yet. Those that have the other one stay in the list. */
export const getAvailableSites = (
	managedSites: ManagedSite[],
	gatewaySites: GatewaySite[],
	gateway: PaymentGatewayId
) =>
	managedSites.filter(
		( { blogId } ) => ! getSiteGateways( gatewaySites, blogId ).includes( gateway )
	);
