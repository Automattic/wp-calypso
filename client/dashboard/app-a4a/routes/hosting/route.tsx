import {
	activeAgencyQuery,
	agencyAnnouncementsQuery,
	agencyProductsQuery,
	queryClient,
	rawUserPreferencesQuery,
	referralsQuery,
	wooCountryRegionsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { pressableLicensesQuery } from '../../../agency/marketplace/hosting/lib/pressable-products';
import { agencyLicensesQuery } from '../../../agency/marketplace/lib/wpcom-hosting';
import { MARKETPLACE_HOSTING_REFER_SEGMENTS } from '../../../agency/marketplace/paths';
import { agencyRoute } from '../route';
import type { HostingSection, ReferHostingType } from '../../../agency/marketplace/paths';

// `/hosting` – hosting plans an agency can buy or refer. Each host
// has its own URL, as in the classic dashboard, so the section survives a refresh.
export const marketplaceHostingRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_marketplace' },
	head: () => ( {
		meta: [
			{
				title: __( 'Hosting' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'hosting',
	loader: async () => {
		const [ agency ] = await Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
		if ( agency?.id ) {
			// The cart total counts the owned WordPress.com sites; warm that
			// query without holding the page on every license the agency has.
			queryClient.prefetchQuery( agencyLicensesQuery( agency.id ) );
			// The referral toggle's commission badge only shows before the first
			// referral, so the page doesn't wait for the full referrals list.
			queryClient.prefetchQuery( referralsQuery( agency.id ) );
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ),
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
				// Loaded up front so the promos don't push the page down when they arrive.
				// They're optional, so a failure leaves them hidden, not the page.
				queryClient
					.ensureQueryData( agencyAnnouncementsQuery( agency.id ) )
					.catch( () => undefined ),
			] );
		}
	},
} );

// Host names aren't translated.
const HOSTING_SECTION_TITLES: Record< HostingSection, string > = {
	wpcom: 'WordPress.com',
	pressable: 'Pressable',
	vip: 'WordPress VIP',
};

const createMarketplaceHostingSectionRoute = ( section: HostingSection ) =>
	createRoute( {
		head: () => ( {
			meta: [
				{
					title: HOSTING_SECTION_TITLES[ section ],
				},
			],
		} ),
		getParentRoute: () => marketplaceHostingRoute,
		path: section,
	} ).lazy( () =>
		import( '../../../agency/marketplace/hosting' ).then( ( d ) =>
			createLazyRoute( `marketplace-hosting-${ section }` )( {
				component: () => <d.default section={ section } />,
			} )
		)
	);

// `/hosting` – the hosts side by side, each leading to its own page.
export const marketplaceHostingIndexRoute = createRoute( {
	getParentRoute: () => marketplaceHostingRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../agency/marketplace/hosting' ).then( ( d ) =>
		createLazyRoute( 'marketplace-hosting-index' )( {
			component: () => <d.default />,
		} )
	)
);

export const marketplaceHostingWpcomRoute = createMarketplaceHostingSectionRoute( 'wpcom' );
export const marketplaceHostingPressableRoute = createMarketplaceHostingSectionRoute( 'pressable' );
export const marketplaceHostingVipRoute = createMarketplaceHostingSectionRoute( 'vip' );

// `/hosting/refer-*` – one shared form to refer a client to
// WordPress VIP or to a Pressable Premium plan, as in the classic dashboard.
const createReferHostingRoute = ( type: ReferHostingType, title: () => string ) =>
	createRoute( {
		head: () => ( {
			meta: [
				{
					title: title(),
				},
			],
		} ),
		getParentRoute: () => marketplaceHostingRoute,
		path: MARKETPLACE_HOSTING_REFER_SEGMENTS[ type ],
		loader: () => queryClient.ensureQueryData( wooCountryRegionsQuery() ),
	} ).lazy( () =>
		import( '../../../agency/marketplace/refer-hosting' ).then( ( d ) =>
			createLazyRoute( `marketplace-hosting-refer-${ type }` )( {
				component: () => <d.default type={ type } />,
			} )
		)
	);

export const marketplaceHostingReferEnterpriseRoute = createReferHostingRoute( 'enterprise', () =>
	__( 'Refer Enterprise Hosting' )
);
export const marketplaceHostingReferPremiumRoute = createReferHostingRoute( 'premium', () =>
	__( 'Refer Premium Plan' )
);
