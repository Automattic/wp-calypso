import { isWpError } from '@automattic/api-core';
import {
	countryListQuery,
	queryClient,
	receiptQuery,
	userReceiptsQuery,
	userTaxDetailsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute, notFound } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../../app/router/redirect';
import { billingHistoryRoute } from '../route';

export const billingHistoryReceiptRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Receipt' ),
			},
		],
	} ),
	getParentRoute: () => billingHistoryRoute,
	loader: async ( { params: { receiptId } } ) => {
		if ( ! /^[1-9]\d*$/.test( receiptId ) ) {
			throw dashboardRedirect( { to: billingHistoryRoute.fullPath, replace: true } );
		}
		await Promise.all( [
			queryClient.ensureQueryData( receiptQuery( parseInt( receiptId ) ) ).catch( ( error ) => {
				if ( isWpError( error ) && error.statusCode === 404 ) {
					throw notFound();
				}
				throw error;
			} ),
			queryClient.ensureQueryData( userReceiptsQuery() ),
			queryClient.ensureQueryData( userTaxDetailsQuery() ),
			queryClient.ensureQueryData( countryListQuery() ),
		] );
	},
	path: '$receiptId',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-history-receipt' )( {
			component: d.default,
		} )
	)
);
