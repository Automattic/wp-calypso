import {
	siteBySlugQuery,
	siteWordPressPrereleaseQuery,
	siteWordPressTrackVersionsQuery,
	siteWordPressVersionQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { canSwitchWordPressVersion } from '../../../../../../sites/wordpress-version/utils';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsWordPressRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: 'WordPress',
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'wordpress',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( canSwitchWordPressVersion( site ) ) {
			// Fire-and-forget the track versions so a slow site or wp.org
			// doesn't hang navigation; the component suspends on them via
			// useSuspenseQuery and falls back to the route's Suspense boundary.
			queryClient.prefetchQuery( siteWordPressTrackVersionsQuery( site.ID ) );
			await Promise.all( [
				queryClient.ensureQueryData( siteWordPressVersionQuery( site.ID ) ),
				// Settles even if the request fails, so the page then shows the generic beta notice.
				queryClient.prefetchQuery( siteWordPressPrereleaseQuery( site.ID ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-wordpress' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
