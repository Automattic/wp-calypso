import {
	fetchAgencyWooPaymentsData,
	fetchJetpackLicenses,
	JetpackLicenseFilter,
	JetpackLicenseSortDirection,
	JetpackLicenseSortField,
} from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';
import { jetpackAgencyLicensesQuery } from './jetpack-agency-licenses';
import { earningsOverride } from './prototype-overrides';

export const WOOPAYMENTS_PLUGIN = 'woocommerce-payments/woocommerce-payments';

export const agencyWooPaymentsDataQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'woopayments', 'data' ],
		queryFn: async () =>
			( earningsOverride( 'woopayments' ) as Awaited<
				ReturnType< typeof fetchAgencyWooPaymentsData >
			> ) ?? fetchAgencyWooPaymentsData( agencyId ),
	} );

/**
 * The agency's attached WooPayments licenses. Canonical options shared by the
 * WooPayments dashboard and the overview store count, so both read the same
 * cache entry — diverging options would silently split the query keys.
 */
export const wooPaymentsLicensesQuery = ( agencyId: number ) => {
	const options = {
		filter: JetpackLicenseFilter.Attached,
		search: 'woopayments',
		sortField: JetpackLicenseSortField.IssuedAt,
		sortDirection: JetpackLicenseSortDirection.Descending,
	};
	return queryOptions( {
		queryKey: jetpackAgencyLicensesQuery( agencyId, options ).queryKey,
		// Development only: the prototype controls' earnings scenario stands in for the request.
		queryFn: async () =>
			( earningsOverride( 'licenses' ) as Awaited< ReturnType< typeof fetchJetpackLicenses > > ) ??
			fetchJetpackLicenses( agencyId, options ),
	} );
};
