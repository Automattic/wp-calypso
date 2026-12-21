import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteScanRoute } from '../route';

export const siteScanHistoryRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'History' ),
			},
		],
	} ),
	getParentRoute: () => siteScanRoute,
	path: 'history',
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-scan-history' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } scanTab="history" />,
		} )
	)
);
