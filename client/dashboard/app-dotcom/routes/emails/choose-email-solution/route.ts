import { productsQuery, queryClient } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { emailsChooseDomainRoute } from '../choose-domain/route';
import { emailsRoute } from '../route';

export const emailsChooseEmailSolutionRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Choose an email solution' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'choose-email-solution',
	beforeLoad: () => {
		if ( ! isEnabled( 'emails/titan-tiers' ) ) {
			throw dashboardRedirect( { to: emailsChooseDomainRoute.fullPath } );
		}
	},
	loader: async () => {
		await queryClient.ensureQueryData( productsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-choose-email-solution' )( {
			component: d.default,
		} )
	)
);
