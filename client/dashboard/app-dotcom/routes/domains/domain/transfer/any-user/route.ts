import { domainQuery, queryClient, domainTransferRequestQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainTransferRoute } from '../route';

export const domainTransferToAnyUserRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer to another user' ),
			},
		],
	} ),
	getParentRoute: () => domainTransferRoute,
	path: 'any-user',
	loader: async ( { params: { domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		await queryClient.ensureQueryData( domainTransferRequestQuery( domainName, domain.blog_id ) );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer-to-any-user' )( {
			component: d.default,
		} )
	)
);
