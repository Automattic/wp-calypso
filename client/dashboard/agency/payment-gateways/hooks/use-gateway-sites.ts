import {
	JetpackLicenseFilter,
	JetpackLicenseSortDirection,
	JetpackLicenseSortField,
} from '@automattic/api-core';
import {
	agencySitesWithPluginsQuery,
	jetpackAgencyLicensesQuery,
	jetpackTestConnectionQuery,
	wooPaymentsLicensesQuery,
} from '@automattic/api-queries';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { STRIPE_PRODUCT_SLUG } from '../../products/utils/product-slugs';
import { PAYMENT_GATEWAYS } from '../utils/gateways';
import type { GatewaySite, PaymentGatewayId } from '../types';
import type { JetpackLicense, JetpackTestConnection } from '@automattic/api-core';
import type { UseQueryResult } from '@tanstack/react-query';

/** The licenses for a gateway that are attached to a site. */
export const gatewayLicensesQuery = ( agencyId: number, gateway: PaymentGatewayId ) =>
	gateway === 'woopayments'
		? wooPaymentsLicensesQuery( agencyId )
		: jetpackAgencyLicensesQuery( agencyId, {
				filter: JetpackLicenseFilter.Attached,
				search: gateway,
				sortField: JetpackLicenseSortField.IssuedAt,
				sortDirection: JetpackLicenseSortDirection.Descending,
			} );

/** The agency's sites that have the gateway's plugin. */
export const gatewayPluginSitesQuery = ( agencyId: number, gateway: PaymentGatewayId ) =>
	agencySitesWithPluginsQuery( agencyId, [ PAYMENT_GATEWAYS[ gateway ].plugin ] );

// The license search also matches site addresses, so a store named after Stripe would come back.
const isGatewayLicense = ( license: JetpackLicense, gateway: PaymentGatewayId ) =>
	gateway === 'woopayments' || license.license_key.startsWith( STRIPE_PRODUCT_SLUG );

export const filterGatewayLicenses = ( licenses: JetpackLicense[], gateway: PaymentGatewayId ) =>
	licenses.filter( ( license ) => isGatewayLicense( license, gateway ) );

// Kept at module scope so `useQueries` sees a stable `combine` reference and can
// memoize its result; an inline function would re-run and return a new array every render.
const combineConnectionResults = (
	results: UseQueryResult< JetpackTestConnection >[]
): boolean[] => results.map( ( result ) => result.data?.connected ?? true );

/**
 * The stores that have a gateway: those with its license attached and those running its
 * plugin, with their connection health.
 */
export function useGatewaySites( agencyId: number, gateway: PaymentGatewayId ) {
	const { data: licenses, isLoading: isLoadingLicenses } = useQuery( {
		...gatewayLicensesQuery( agencyId, gateway ),
		enabled: !! agencyId,
		refetchOnWindowFocus: false,
	} );
	const { data: pluginSites, isLoading: isLoadingPluginSites } = useQuery( {
		...gatewayPluginSitesQuery( agencyId, gateway ),
		enabled: !! agencyId,
		refetchOnWindowFocus: false,
	} );

	const knownSites = useMemo( () => {
		const licensedSites = filterGatewayLicenses( licenses ?? [], gateway ).map(
			( license ): GatewaySite => ( {
				blogId: license.blog_id ?? 0,
				siteUrl: license.siteurl ?? '',
				state: '',
				gateway,
			} )
		);
		const installedSites = ( pluginSites ?? [] ).map( ( site ): GatewaySite => ( {
			blogId: site.blog_id,
			siteUrl: site.url,
			state: site.state,
			gateway,
		} ) );
		// A licensed store that also has the plugin is listed once, with the plugin's state.
		return Array.from(
			new Map(
				[ ...licensedSites, ...installedSites ].map( ( site ) => [ site.blogId, site ] )
			).values()
		);
	}, [ licenses, pluginSites, gateway ] );

	const connections = useQueries( {
		queries: knownSites.map( ( { blogId } ) => ( {
			...jetpackTestConnectionQuery( blogId, true ),
			staleTime: 1000 * 60,
		} ) ),
		combine: combineConnectionResults,
	} );

	const sites = useMemo(
		() =>
			knownSites.map( ( site, index ) =>
				connections[ index ] === false ? { ...site, state: 'disconnected' } : site
			),
		[ knownSites, connections ]
	);

	return { sites, isLoading: isLoadingLicenses || isLoadingPluginSites };
}
