import {
	domainQuery,
	queryClient,
	domainConnectionSetupInfoQuery,
	domainMappingStatusQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

export const domainConnectionSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domain connection setup' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'domain-connection-setup',
	loader: async ( { params: { domainName }, location } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		// Build the return URL from the location being loaded, as `window.location` still holds the
		// previous page during a navigation, so the page would miss this query and fetch it again.
		await Promise.all( [
			queryClient.ensureQueryData(
				domainConnectionSetupInfoQuery(
					domainName,
					domain.blog_id,
					`${ window.location.origin + location.pathname }?step=dc_return`
				)
			),
			queryClient.ensureQueryData( domainMappingStatusQuery( domainName ) ),
		] );
	},
	validateSearch: ( search ): { error?: string; error_description?: string; step?: string } => {
		// Validate query parameters for Domain Connect flow
		return {
			error: typeof search.error === 'string' ? search.error : undefined,
			error_description:
				typeof search.error_description === 'string' ? search.error_description : undefined,
			step: typeof search.step === 'string' ? search.step : undefined,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-connection-setup' )( {
			component: d.default,
		} )
	)
);
