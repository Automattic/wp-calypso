import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { agencySiteScanRoute } from '../route';

export const agencySiteScanActiveRoute = createRoute( {
	getParentRoute: () => agencySiteScanRoute,
	path: 'active',
} ).lazy( () =>
	import( '../../../../../../agency/sites/site/scan-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-scan-active' )( {
			component: () => <d.default scanTab="active" />,
		} )
	)
);
