import {
	domainQuery,
	queryClient,
	domainWhoisQuery,
	smsCountryCodesQuery,
} from '@automattic/api-queries';
import { translationExists } from '@automattic/i18n-utils';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

export const domainContactInfoRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: translationExists( 'Contact details & privacy' )
					? __( 'Contact details & privacy' )
					: __( 'Contact details' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'contact-info',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainWhoisQuery( domainName ) ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
	component: lazyRouteComponent( () => import( '.' ) ),
	errorComponent: lazyRouteComponent( () => import( './error' ) ),
} );
