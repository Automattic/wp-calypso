import { sitePlansQuery, siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { redirectAsNotAllowed } from '../../../../../app/router/redirect';
import { ensureFreePlanTrialOfferData } from '../../../../../sites/free-plan-trial/utils/ensure-free-plan-trial-offer-data';
import { siteRoute } from '../route';
import type { SitePlansSearch } from '.';

export const sitePlansRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Plans' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'plans',
	validateSearch: ( search ): SitePlansSearch => ( {
		redirect_to: typeof search.redirect_to === 'string' ? search.redirect_to : undefined,
	} ),
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! isEnabled( 'dashboard/plans' ) ) {
			throw redirectAsNotAllowed( { to: siteRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await Promise.all( [
			queryClient.ensureQueryData( sitePlansQuery( site.ID ) ),
			ensureFreePlanTrialOfferData( site ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-plans' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ sitePlansRoute.useSearch() }
				/>
			),
		} )
	)
);
