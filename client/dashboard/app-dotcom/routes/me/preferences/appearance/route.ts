import { queryClient, rawUserPreferencesQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { isDashboardBackport } from '../../../../../utils/is-dashboard-backport';
import { preferencesRoute } from '../route';

export const preferencesAppearanceRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Appearance' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'appearance',
	beforeLoad: async ( { context } ) => {
		if (
			! context.config.supports.darkMode ||
			! context.config.supports.colorScheme ||
			isDashboardBackport()
		) {
			throw dashboardRedirect( { to: '/me/preferences', replace: true } );
		}

		// Gate the page like the Appearance summary button so it can't be reached by direct URL.
		const preferences = await queryClient.ensureQueryData( rawUserPreferencesQuery() );
		const hasUsedColorScheme = preferences[ 'hosting-dashboard-color-scheme' ] !== undefined;

		if ( ! isEnabled( 'dashboard/dark-mode-rollout' ) && ! hasUsedColorScheme ) {
			throw dashboardRedirect( { to: '/me/preferences', replace: true } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-appearance' )( {
			component: d.default,
		} )
	)
);
