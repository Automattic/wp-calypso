import { activeAgencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { getPressableOwnershipType } from '../../../agency/marketplace/hosting/lib/pressable-products';
import { dashboardRedirect, redirectAsNotAllowed } from '../../../app/router/redirect';
import { exclusiveOffersRoute } from '../exclusive-offers/route';
import { marketplaceHostingRoute } from '../hosting/route';
import { marketplaceProductsRoute } from '../products/route';
import { marketplacePurchasesRoute } from '../purchases/route';
import { isRouteAllowedByCapabilities, agencyRoute } from '../route';
import type { AgencySupports } from '../../../app/context';
import type { AnyRoute } from '@tanstack/react-router';

export type MarketplaceSection = {
	route: AnyRoute;
	supports: keyof AgencySupports;
	label: () => string;
};

// The Marketplace sections in sidebar order: the sidebar renders one sub-item
// per accessible section, and the `/marketplace` redirect sends the user to
// the first section their app variant supports and their capabilities allow.
// Purchases is part of the Marketplace feature, so it shares the flag.
// A function, not an array: the routes import the shell, which renders the
// sidebar, so an array built on import could hold routes not loaded yet.
export const getMarketplaceSections = (): MarketplaceSection[] => [
	{ route: marketplaceHostingRoute, supports: 'marketplace', label: () => __( 'Hosting' ) },
	{
		route: marketplaceProductsRoute,
		supports: 'marketplace',
		label: () => __( 'Plugins and add-ons' ),
	},
	{ route: marketplacePurchasesRoute, supports: 'marketplace', label: () => __( 'Purchases' ) },
	{
		route: exclusiveOffersRoute,
		supports: 'exclusiveOffers',
		label: () => __( 'Exclusive offers' ),
	},
];

export function isMarketplaceSectionAvailable(
	section: MarketplaceSection,
	agencySupports: AgencySupports,
	capabilities: readonly string[]
): boolean {
	return (
		agencySupports[ section.supports ] &&
		isRouteAllowedByCapabilities( section.route, capabilities )
	);
}

// `/marketplace` – no screen of its own; sends the user to the first Marketplace
// section their capabilities allow, so stale `/marketplace` links keep working.
export const marketplaceRoute = createRoute( {
	// Any-of: reaching the redirect only requires access to one of the sections.
	staticData: {
		requiresAgencyCapability: [
			'a4a_read_marketplace',
			'a4a_read_exclusive_offers',
			'a4a_jetpack_licensing',
		],
	},
	getParentRoute: () => agencyRoute,
	path: 'marketplace',
	beforeLoad: async ( { cause, context } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agencySupports = context.config.supports.agency;
		const activeAgency = await queryClient.ensureQueryData( activeAgencyQuery() );
		const capabilities = activeAgency?.user?.capabilities ?? [];
		const availableSections = agencySupports
			? getMarketplaceSections().filter( ( section ) =>
					isMarketplaceSectionAvailable( section, agencySupports, capabilities )
				)
			: [];
		// Pressable owners mostly come to buy products, so they land on Products as in classic.
		const ownsPressable = getPressableOwnershipType( activeAgency ) !== 'none';
		const destination =
			( ownsPressable &&
				availableSections.find( ( section ) => section.route === marketplaceProductsRoute ) ) ||
			availableSections[ 0 ];

		if ( ! destination ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}

		throw dashboardRedirect( { to: destination.route.fullPath } );
	},
} );
