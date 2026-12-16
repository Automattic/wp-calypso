import {
	domainQuery,
	queryClient,
	domainWhoisQuery,
	smsCountryCodesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { queryParamToArray } from '../../../../utils/url';
import { domainsRoute } from '../route';

export const domainsContactInfoRoute = createRoute( {
	getParentRoute: () => domainsRoute,
	head: () => ( {
		meta: [
			{
				title: __( 'Domain contact details' ),
			},
		],
	} ),
	path: 'contact-info',
	beforeLoad: async ( { search } ) => {
		const selected = queryParamToArray( ( search as { selected: unknown } ).selected );

		if ( selected.length === 0 ) {
			throw dashboardRedirect( { to: '/domains' } );
		}
	},
	loaderDeps: ( { search } ) => {
		return {
			selectedDomains: queryParamToArray( ( search as { selected: unknown } ).selected ),
		};
	},
	loader: async ( { deps: { selectedDomains } } ) => {
		const [ domainDetails, whoisData ] = await Promise.all( [
			Promise.all(
				selectedDomains.map( ( domain ) => queryClient.ensureQueryData( domainQuery( domain ) ) )
			),
			Promise.all(
				selectedDomains.map( ( domain ) =>
					queryClient.ensureQueryData( domainWhoisQuery( domain ) )
				)
			),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
		return { domainDetails, whoisData };
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domains-contact-info' )( {
			component: d.default,
		} )
	)
);
