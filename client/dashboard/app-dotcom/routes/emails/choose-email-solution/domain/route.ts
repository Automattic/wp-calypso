import {
	domainQuery,
	productsQuery,
	queryClient,
	siteByIdQuery,
	siteProductsQuery,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { emailsRoute, redirectIfInvalidDomain } from '../../route';

export const emailsChooseEmailSolutionDomainRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Choose an email solution' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'choose-email-solution/$domain',
	validateSearch: ( search ): { intent?: 'upgrade' } => {
		return {
			intent: search.intent === 'upgrade' ? 'upgrade' : undefined,
		};
	},
	beforeLoad: async ( { params: { domain: domainName } } ) => {
		await redirectIfInvalidDomain( domainName );
	},
	loader: async ( { params: { domain: domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		// Warm the same products query useEmailProduct reads (site-specific when
		// the domain has a site) so prices render on the first load instead of
		// flashing a $0 fallback.
		const products = domain.blog_id
			? queryClient.ensureQueryData( siteProductsQuery( domain.blog_id ) )
			: queryClient.ensureQueryData( productsQuery() );
		const site = queryClient.ensureQueryData( siteByIdQuery( domain.blog_id ) );

		await Promise.all( [ products, site ] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-choose-email-solution-domain' )( {
			component: d.default,
		} )
	)
);
