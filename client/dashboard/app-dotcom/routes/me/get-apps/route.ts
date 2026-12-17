import { localizeUrl } from '@automattic/i18n-utils';
import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const getAppsRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'get-apps',
	beforeLoad: () => {
		throw dashboardRedirect( {
			href: localizeUrl( 'https://apps.wordpress.com/' ),
			reloadDocument: true,
		} );
	},
} );
