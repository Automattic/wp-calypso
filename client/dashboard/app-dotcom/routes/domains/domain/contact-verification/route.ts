import { domainQuery, queryClient, domainWhoisQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

export const domainContactVerificationRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Contact verification' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'contact-verification',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainWhoisQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-contact-verification' )( {
			component: d.default,
		} )
	)
);
