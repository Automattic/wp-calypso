import { activeAgencyQuery, queryClient, rawUserPreferencesQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/purchases` – licenses, invoices, and payment methods
export const marketplacePurchasesRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_jetpack_licensing' },
	head: () => ( {
		meta: [
			{
				title: __( 'Purchases' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'purchases',
	// The list's page, search and status filter.
	validateSearch: (
		search: Record< string, unknown >
	): {
		page?: number;
		search?: string;
		status?: string;
	} => {
		const page = Number( search.page );
		const asString = ( value: unknown ) => ( typeof value === 'string' ? value : undefined );
		return {
			page: Number.isInteger( page ) && page > 0 ? page : undefined,
			search: asString( search.search ),
			status: asString( search.status ),
		};
	},
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} );

export const marketplacePurchasesIndexRoute = createRoute( {
	getParentRoute: () => marketplacePurchasesRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../agency/marketplace/purchases' ).then( ( d ) =>
		createLazyRoute( 'marketplace-purchases' )( {
			component: d.default,
		} )
	)
);
