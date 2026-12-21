import { siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { isInJetpackCriticalErrorState } from '../../../../../sites/jetpack-critical-error/utils';
import { siteRoute, siteOverviewRoute } from '../route';

export const siteCriticalErrorRoute = createRoute( {
	staticData: { availableToInaccessibleJetpackSites: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Your site cannot currently be reached' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'critical-error',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! isInJetpackCriticalErrorState( site ) ) {
			throw dashboardRedirect( { to: siteOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-critical-error' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
