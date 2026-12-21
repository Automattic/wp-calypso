import {
	bulkDomainUpdateStatusQuery,
	domainsQuery,
	siteBySlugQuery,
	siteRedirectQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateDataViewsSearch } from '../../../../../utils/dataviews-search';
import { siteRoute } from '../route';
import type { SiteDomainsSearch } from '.';

export const siteDomainsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'domains', availableToInaccessibleJetpackSites: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Domains' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'domains',
	// Deep link for Calypso's domain management page, which has no dashboard
	// equivalent for the free address and redirects here instead.
	validateSearch: ( search ): SiteDomainsSearch => ( {
		...validateDataViewsSearch( search ),
		action: search.action === 'change-site-address' ? 'change-site-address' : undefined,
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		await Promise.all( [
			queryClient.ensureQueryData( domainsQuery() ),
			queryClient.ensureQueryData( siteRedirectQuery( site.ID ) ),
			queryClient.ensureQueryData( bulkDomainUpdateStatusQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-domains' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ siteDomainsRoute.useSearch() }
				/>
			),
		} )
	)
);
