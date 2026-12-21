import {
	activeAgencyQuery,
	agencyProductsQuery,
	queryClient,
	referralsQuery,
	referralCommissionPayoutQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute, Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../../route';
import type { Referral } from '@automattic/api-core';

// `/referrals/$referralId` – referral (client) detail view; hosts the tab routes
export const referralRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: ( { loaderData }: { loaderData?: { referral?: Referral } } ) => ( {
		meta: [ { title: loaderData?.referral?.client.email || __( 'Referral details' ) } ],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'referrals/$referralId',
	loader: async ( { params: { referralId } } ) => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		const agencyId = agency?.id ?? 0;
		if ( ! agencyId ) {
			return {};
		}
		const [ referrals ] = await Promise.all( [
			queryClient.ensureQueryData( referralsQuery( agencyId ) ),
			queryClient.ensureQueryData( agencyProductsQuery( agencyId ) ).catch( () => undefined ),
		] );
		queryClient.prefetchQuery( referralCommissionPayoutQuery( agencyId ) );
		return { referral: referrals.find( ( item ) => String( item.id ) === referralId ) };
	},
	component: Outlet,
} );

export const referralIndexRoute = createRoute( {
	getParentRoute: () => referralRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'referral-index' )( { component: d.default } ) )
);
