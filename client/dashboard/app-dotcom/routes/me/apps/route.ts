import { localizeUrl } from '@automattic/i18n-utils';
import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const appsRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'apps',
	beforeLoad: () => {
		throw dashboardRedirect( {
			href: localizeUrl( 'https://apps.wordpress.com/' ),
			reloadDocument: true,
		} );
	},
} );
