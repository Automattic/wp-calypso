import {
	queryClient,
	domainAvailabilityQuery,
	domainInboundTransferStatusQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

export const domainTransferSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domain transfer setup' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'domain-transfer-setup',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainAvailabilityQuery( domainName ) ),
			queryClient.ensureQueryData( domainInboundTransferStatusQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer-setup' )( {
			component: d.default,
		} )
	)
);
