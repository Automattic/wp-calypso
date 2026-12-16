import {
	activeAgencyQuery,
	agencyAnnouncementsQuery,
	agencyProductsQuery,
	queryClient,
	rawUserPreferencesQuery,
	referralsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { pressableLicensesQuery } from '../../../agency/marketplace/hosting/lib/pressable-products';
import { agencyLicensesQuery } from '../../../agency/marketplace/lib/wpcom-hosting';
import { agencyRoute } from '../route';

// `/products` – à la carte products an agency can buy or refer
export const marketplaceProductsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_marketplace' },
	head: () => ( {
		meta: [
			{
				title: __( 'Plugins and add-ons' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'products',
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
				// The cart prices Pressable plans by whether the agency owns one.
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
				// Loaded up front so the promos don't push the page down when they arrive.
				// They're optional, so a failure leaves them hidden, not the page.
				queryClient
					.ensureQueryData( agencyAnnouncementsQuery( agency.id ) )
					.catch( () => undefined ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../../agency/marketplace/products' ).then( ( d ) =>
		createLazyRoute( 'marketplace-products' )( {
			component: d.default,
		} )
	)
);
