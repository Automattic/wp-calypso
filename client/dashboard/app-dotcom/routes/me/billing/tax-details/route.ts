import {
	countryListQuery,
	geoLocationQuery,
	queryClient,
	userTaxDetailsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { billingRoute } from '../route';

export const billingTaxDetailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Tax details' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: '/tax-details',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( geoLocationQuery() ),
			queryClient.ensureQueryData( countryListQuery() ),
			queryClient.ensureQueryData( userTaxDetailsQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-tax-details' )( {
			component: d.default,
		} )
	)
);
