import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteScanRoute } from '../route';

export const siteScanActiveRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Active threats' ),
			},
		],
	} ),
	getParentRoute: () => siteScanRoute,
	path: 'active',
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-scan-active' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } scanTab="active" />,
		} )
	)
);
