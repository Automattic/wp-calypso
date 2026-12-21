import {
	queryClient,
	siteBySlugQuery,
	siteWordPressPrereleaseQuery,
	siteWordPressTrackVersionsQuery,
	siteWordPressVersionQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { canSwitchWordPressVersion } from '../../../../../../sites/wordpress-version/utils';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsWordPressRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: 'WordPress' } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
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
	import( '../../../../../../app-dotcom/routes/sites/site/settings/wordpress' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-wordpress' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
