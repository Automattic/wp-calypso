import { domainQuery, queryClient, domainConnectionSetupInfoQuery } from '@automattic/api-queries';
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
	loader: async ( { params: { domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		await queryClient.ensureQueryData(
			domainConnectionSetupInfoQuery(
				domainName,
				domain.blog_id,
				`${ location.origin + location.pathname }?step=dc_return`
			)
		);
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
