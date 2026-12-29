import {
	createAgencySite,
	fetchAgencyDevSiteLicense,
	fetchAgencyMigrationCommissionSites,
	fetchAgencyPendingSites,
	fetchAgencySites,
	fetchAgencySitesWithPlugins,
	provisionAgencyDevSite,
	provisionAgencySite,
	removeAgencySite,
	validateAgencySiteAddress,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { agencyQuery } from './agency';
import { invalidateAgencyLicenses } from './agency-licenses';
import { queryClient } from './query-client';
import { siteBySlugQuery } from './site';
import type {
	AgencySite,
	FetchAgencySitesOptions,
	ProvisionAgencyDevSiteParams,
	ProvisionAgencySiteParams,
} from '@automattic/api-core';

// Backs the agency-scoped `/agency/{id}/sites` endpoint, narrowed to sites with
// the given plugins installed. For the general managed-sites list (with paging
// and total count) use `jetpack-agency-sites` (`/jetpack-agency/sites`) instead.
export const agencySitesWithPluginsQuery = ( agencyId: number, plugins: string[] ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'sites-with-plugins', plugins ],
		queryFn: () => fetchAgencySitesWithPlugins( agencyId, plugins ),
	} );

// The development license of one of the agency's sites, which a referral hands to the client.
export const agencyDevSiteLicenseQuery = ( agencyId: number, blogId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'sites', blogId, 'dev-license' ] as const,
		queryFn: () => fetchAgencyDevSiteLicense( agencyId, blogId ),
		enabled: agencyId > 0 && blogId > 0,
		// A site without a license is an answer, not a glitch to retry.
		retry: false,
		meta: { persist: false },
	} );

// Sites the agency has paid for but not yet set up.
export const agencyPendingSitesQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'sites', 'pending' ] as const,
		queryFn: () => fetchAgencyPendingSites( agencyId ),
		// Not persisted: checkout and provisioning both change this server-side.
		meta: { persist: false },
	} );

export interface ImportAgencySitesResult {
	imported: number[];
	failed: number[];
}

/**
 * Brings the selected sites under the agency's management, one request each.
 *
 * A partial failure resolves rather than rejects, so callers can report what
 * did land; only a run where nothing succeeded is an error.
 */
export const agencySitesImportMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-sites-import' },
		mutationFn: async ( blogIds: number[] ): Promise< ImportAgencySitesResult > => {
			const results = await Promise.allSettled(
				blogIds.map( ( blogId ) => createAgencySite( agencyId, blogId ) )
			);

			const imported: number[] = [];
			const failed: number[] = [];

			results.forEach( ( result, index ) => {
				const succeeded = result.status === 'fulfilled' && result.value?.success !== false;
				( succeeded ? imported : failed ).push( blogIds[ index ] );
			} );

			if ( ! imported.length ) {
				const rejection = results.find( ( result ) => result.status === 'rejected' );
				throw rejection ? rejection.reason : new Error( 'No sites could be added.' );
			}

			return { imported, failed };
		},
	} );

/**
 * Every site the agency has. Backs the readiness check behind the provisioning
 * notice, which polls it while a site is being created.
 */
export const provisionedAgencySitesQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'sites', 'provisioned' ] as const,
		queryFn: () => fetchAgencyMigrationCommissionSites( agencyId ),
		// Not persisted: it is polled while a site is created, and the full site
		// list is too large to rewrite to storage on every poll.
		meta: { persist: false },
	} );

export const provisionAgencySiteMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-site-provision' },
		mutationFn: ( params: ProvisionAgencySiteParams ) => provisionAgencySite( agencyId, params ),
		onSuccess: () =>
			queryClient.invalidateQueries( { queryKey: agencyPendingSitesQuery( agencyId ).queryKey } ),
	} );

/**
 * Creates a free development site. It consumes one of the agency's dev
 * licenses, so the license queries are invalidated: the remaining allowance
 * gates both create-site CTAs, and the new license belongs in Purchases.
 */
export const provisionAgencyDevSiteMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-dev-site-provision' },
		mutationFn: ( params: ProvisionAgencyDevSiteParams ) =>
			provisionAgencyDevSite( agencyId, params ),
		onSuccess: () => {
			invalidateAgencyLicenses( agencyId );
			queryClient.invalidateQueries( { queryKey: agencyPendingSitesQuery( agencyId ).queryKey } );
		},
	} );

/**
 * Removes a site from the agency's dashboard.
 *
 * Callers refresh the sites list themselves: the backend takes a moment to drop
 * the site from it, so the refresh is a delayed pair rather than a single
 * invalidation, and the modal holds itself open until it has run.
 */
export const agencySiteRemoveMutation = ( agencyId?: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-site-remove' },
		mutationFn: ( siteId: number ) => {
			if ( ! agencyId ) {
				throw new Error( 'No active agency found for the current user.' );
			}
			return removeAgencySite( agencyId, siteId );
		},
	} );

/**
 * Whether the agency can claim `{siteName}.wordpress.com`, keyed by name so each
 * address gets its own entry.
 *
 * Not persisted: an address is only free until someone else takes it, so a
 * verdict read back from storage says nothing about now.
 */
export const agencySiteAddressValidationQuery = ( agencyId: number, siteName: string ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'validate-site-address', siteName ] as const,
		queryFn: () => validateAgencySiteAddress( agencyId, siteName ),
		meta: { persist: false },
	} );

export const agencySitesQueryKey = [ 'agency-sites' ];

async function resolveAgencyId(): Promise< number > {
	const agency = await queryClient.ensureQueryData( agencyQuery() );
	if ( ! agency.id ) {
		throw new Error( 'No active agency found for the current user.' );
	}
	return agency.id;
}

// Pass an explicit `agencyId` (e.g. from Redux in the classic A4A app) to skip
// the async agency resolution; otherwise the active agency is resolved for you.
// The full response (including `total`) is returned so callers can paginate.
export const paginatedAgencySitesQuery = (
	options: FetchAgencySitesOptions = {},
	agencyId?: number
) =>
	queryOptions( {
		queryKey: [ ...agencySitesQueryKey, 'paginated', agencyId ?? null, options ],
		queryFn: async () => fetchAgencySites( agencyId ?? ( await resolveAgencyId() ), options ),
	} );

export const agencySitesQuery = ( options: FetchAgencySitesOptions = {} ) =>
	queryOptions( {
		queryKey: [ ...agencySitesQueryKey, options ],
		queryFn: async () => ( await fetchAgencySites( await resolveAgencyId(), options ) ).sites,
	} );

// The index may store either the `.wordpress.com` or `.wpcomstaging.com` URL,
// so search by subdomain and match by blog ID. TODO: replace with a dedicated
// single-site endpoint.
export const agencySiteQuery = ( siteUrl: string ) =>
	queryOptions( {
		queryKey: [ ...agencySitesQueryKey, 'site', siteUrl ],
		queryFn: async () => {
			const [ agencyId, site ] = await Promise.all( [
				resolveAgencyId(),
				queryClient.ensureQueryData( siteBySlugQuery( siteUrl ) ),
			] );
			const findSite = ( sites: AgencySite[] ) =>
				sites.find( ( agencySite ) => agencySite.blog_id === site.ID ) ?? null;

			const { sites: searchResults } = await fetchAgencySites( agencyId, {
				search: siteUrl.replace( /^www\./, '' ).split( '.' )[ 0 ],
				per_page: 100,
			} );
			const match = findSite( searchResults );
			if ( match ) {
				return match;
			}

			const { total } = await fetchAgencySites( agencyId, { per_page: 1 } );
			if ( ! total ) {
				return null;
			}

			const { sites } = await fetchAgencySites( agencyId, { per_page: total } );
			return findSite( sites );
		},
	} );

// The blog IDs the agency already manages, so the import picker can leave them
// out. The endpoint has no "all" mode, so the count comes first and sizes the
// second request.
export const agencyManagedSiteIdsQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ ...agencySitesQueryKey, 'managed-ids', agencyId ] as const,
		queryFn: async (): Promise< number[] > => {
			const { total } = await fetchAgencySites( agencyId, { per_page: 1 } );

			if ( ! total ) {
				return [];
			}

			const { sites } = await fetchAgencySites( agencyId, { per_page: total } );
			return sites.map( ( site ) => site.blog_id );
		},
	} );
