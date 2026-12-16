import {
	activeAgencyQuery,
	agencyDevSiteLicenseQuery,
	agencyProductsQuery,
	queryClient,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { parseFromSearch } from '../../../agency/lib/from-search';
import { pressableLicensesQuery } from '../../../agency/marketplace/hosting/lib/pressable-products';
import { isAgencyApproved } from '../../../agency/marketplace/is-agency-approved';
import { agencyLicensesQuery } from '../../../agency/marketplace/lib/wpcom-hosting';
import { dashboardRedirect } from '../../../app/router/redirect';
import { agencyRoute } from '../route';

// `/referral-checkout` – request a client's payment for the referral
// cart, or for the plan of one development site when `referral_blog_id`
// names it. Takes the whole screen, like the WordPress.com checkout the paid
// cart goes to; `from` is the page the Back link returns to. An agency that is
// not approved yet is sent back to the marketplace.
export const marketplaceReferralCheckoutRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_marketplace', isFullscreen: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Referral checkout' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'referral-checkout',
	validateSearch: (
		search: Record< string, unknown >
	): { from?: string; referral_blog_id?: number } => {
		const referralBlogId = Number( search.referral_blog_id );
		return {
			from: parseFromSearch( search ),
			referral_blog_id:
				Number.isInteger( referralBlogId ) && referralBlogId > 0 ? referralBlogId : undefined,
		};
	},
	loaderDeps: ( { search: { referral_blog_id } } ) => ( { referral_blog_id } ),
	loader: async ( { deps: { referral_blog_id } } ) => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! isAgencyApproved( agency ) ) {
			throw dashboardRedirect( { to: '/marketplace' } );
		}
		if ( agency?.id ) {
			queryClient.prefetchQuery( agencyLicensesQuery( agency.id ) );
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ),
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
				referral_blog_id &&
					queryClient
						.ensureQueryData( agencyDevSiteLicenseQuery( agency.id, referral_blog_id ) )
						.catch( () => undefined ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../../agency/marketplace/referral-checkout' ).then( ( d ) =>
		createLazyRoute( 'marketplace-referral-checkout' )( {
			component: d.default,
		} )
	)
);
