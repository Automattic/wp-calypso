import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../route';

export const sitePausedRoute = createRoute( {
	staticData: { isFullscreen: true },
	head: () => ( {
		meta: [
			{
				title: __( 'This site is paused' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'paused',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-paused' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
