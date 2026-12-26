import {
	activeAgencyQuery,
	agencyProductsQuery,
	agencySiteQuery,
	jetpackTestConnectionQuery,
	queryClient,
	siteBySlugQuery,
	sitePerformancePagesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute, notFound } from '@tanstack/react-router';
import { pressableLicensesQuery } from '../../../../agency/pressable/utils/products';
import { isTeamMemberWithoutSiteAccess } from '../../../../agency/sites/utils/access';
import { isPressableSite } from '../../../../agency/sites/utils/sites';
import { dashboardRedirect, redirectAsNotAllowed } from '../../../../app/router/redirect';
import { getSiteTypeFeatureSupports } from '../../../../sites/utils/type-feature-support';
import { getSiteDisplayName } from '../../../../utils/site-name';
import { agencyRoute } from '../../route';
import type { Site } from '@automattic/api-core';

// `/sites/$siteSlug` – agency site detail (a layout that hosts the section routes)
export const agencySiteRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_managed_sites' },
	head: ( { params: { siteSlug } }: { params: { siteSlug: string } } ) => {
		const site = queryClient.getQueryData< Site >( siteBySlugQuery( siteSlug ).queryKey );
		return { meta: [ { title: site && getSiteDisplayName( site ) } ] };
	},
	getParentRoute: () => agencyRoute,
	path: 'sites/$siteSlug',
	beforeLoad: async ( { cause, params: { siteSlug }, matches } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		let site;
		try {
			site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		} catch {
			// Do nothing and propagate the error through the loader function.
			return;
		}

		// Keep the router in sync with the sidebar, which only offers the overview
		// to team members without access to the site. The overview explains how
		// to get access.
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if (
			isTeamMemberWithoutSiteAccess( site, agency ) &&
			! isOnAgencySiteOverviewRoute( matches.at( -1 )?.routeId )
		) {
			throw dashboardRedirect( { to: `/sites/${ siteSlug }` } );
		}

		const siteTypeSupports = getSiteTypeFeatureSupports( site );
		for ( const match of matches ) {
			const required = match.staticData?.requiresSiteTypeSupport;
			if ( required && ! siteTypeSupports[ required ] ) {
				throw redirectAsNotAllowed( { to: `/sites/${ siteSlug }` } );
			}
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		// The sidebar needs the full site to decide section visibility before first paint.
		const [ site ] = await Promise.all( [
			queryClient.ensureQueryData( agencySiteQuery( siteSlug ) ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
		if ( ! site ) {
			throw notFound();
		}
		return site;
	},
} ).lazy( () =>
	import( './layout' ).then( ( d ) =>
		createLazyRoute( 'agency-site' )( {
			component: d.default,
		} )
	)
);

export const agencySiteOverviewRoute = createRoute( {
	getParentRoute: () => agencySiteRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const [ site, agencySite, agency ] = await Promise.all( [
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
			queryClient.ensureQueryData( agencySiteQuery( siteSlug ) ),
			queryClient.ensureQueryData( activeAgencyQuery() ),
		] );
		if ( isTeamMemberWithoutSiteAccess( site, agency ) ) {
			return;
		}

		queryClient.prefetchQuery( sitePerformancePagesQuery( site.ID ) );

		// Settle the connection before first paint, so a healthy site does not
		// show a connection error first.
		if ( site.__inaccessible_jetpack_error && agencySite ) {
			await queryClient
				.fetchQuery( {
					...jetpackTestConnectionQuery( agencySite.blog_id, !! agencySite.is_connection_healthy ),
					staleTime: 1000 * 60,
					retry: false,
				} )
				.catch( () => undefined );
		}

		// Settle the plan card before first paint, so a Pressable site does not
		// show the Jetpack card first and then swap to the Pressable one.
		if ( isPressableSite( agencySite ) && agency?.id ) {
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ).catch( () => undefined ),
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
			] );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agency-site-overview' )( {
			component: d.default,
		} )
	)
);

export function isOnAgencySiteOverviewRoute( routeId: string | undefined ) {
	return routeId === agencySiteOverviewRoute.id;
}
