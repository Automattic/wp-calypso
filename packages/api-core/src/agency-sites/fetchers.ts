import { FreeSiteAddressType } from '../site-address-change/types';
import { wpcom } from '../wpcom-fetcher';
import type {
	AgencyDevSiteLicense,
	AgencyPendingSite,
	AgencySiteAddressValidation,
	AgencySiteWithPlugin,
	CreateAgencySiteResponse,
	FetchAgencySitesOptions,
	FetchAgencySitesResponse,
} from './types';

export async function fetchAgencySitesWithPlugins(
	agencyId: number,
	plugins: string[]
): Promise< AgencySiteWithPlugin[] > {
	return wpcom.req.get(
		{
			apiNamespace: 'wpcom/v2',
			path: `/agency/${ agencyId }/sites`,
		},
		{
			filters: {
				plugins,
			},
		}
	);
}

export async function fetchAgencyPendingSites( agencyId: number ): Promise< AgencyPendingSite[] > {
	return wpcom.req.get( {
		apiNamespace: 'wpcom/v2',
		path: `/agency/${ agencyId }/sites/pending`,
	} );
}

/** Brings a site the user already owns under the agency's management. */
export async function createAgencySite(
	agencyId: number,
	blogId: number
): Promise< CreateAgencySiteResponse > {
	return wpcom.req.post( {
		apiNamespace: 'wpcom/v2',
		path: `/agency/${ agencyId }/sites`,
		body: { blog_id: blogId },
	} );
}

/**
 * Checks whether the agency can claim `{siteName}.wordpress.com`. A POST, but
 * it only validates: the address is not reserved until the site is provisioned.
 */
export async function validateAgencySiteAddress(
	agencyId: number,
	siteName: string
): Promise< AgencySiteAddressValidation > {
	return wpcom.req.post(
		{
			apiNamespace: 'wpcom/v2',
			path: `/agency/${ agencyId }/validate-site-address`,
		},
		{ site_name: siteName, domain: 'wordpress.com', type: FreeSiteAddressType.BLOG }
	);
}

export async function fetchAgencyDevSiteLicense(
	agencyId: number,
	blogId: number
): Promise< AgencyDevSiteLicense > {
	return wpcom.req.get(
		{
			apiNamespace: 'wpcom/v2',
			path: '/agency/license/dev-site',
		},
		{ agency_id: agencyId, blog_id: blogId }
	);
}

export async function fetchAgencySites(
	agencyId: number,
	{
		search,
		sort_field = 'url',
		sort_direction = 'asc',
		page,
		per_page,
		not_multisite,
	}: FetchAgencySitesOptions = {}
): Promise< FetchAgencySitesResponse > {
	const data: FetchAgencySitesResponse = await wpcom.req.get(
		{
			path: '/jetpack-agency/sites',
			apiNamespace: 'wpcom/v2',
		},
		{
			agency_id: agencyId,
			...( search ? { query: search } : {} ),
			...( page ? { page } : {} ),
			...( per_page ? { per_page } : {} ),
			...( sort_field ? { sort_field } : {} ),
			...( sort_direction ? { sort_direction } : {} ),
			...( not_multisite ? { not_multisite: true } : {} ),
		}
	);

	return {
		sites: data.sites ?? [],
		total: data.total ?? 0,
	};
}
