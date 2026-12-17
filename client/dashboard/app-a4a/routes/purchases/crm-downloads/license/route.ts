import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { CRM_DOWNLOADS_SEGMENT } from '../../../../../agency/utils/marketplace-paths';
import { purchasesRoute } from '../../route';

// `/purchases/crm-downloads/$licenseKey` – Jetpack CRM extension downloads
export const purchasesCrmDownloadsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'CRM downloads' ),
			},
		],
	} ),
	getParentRoute: () => purchasesRoute,
	path: `${ CRM_DOWNLOADS_SEGMENT }/$licenseKey`,
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'purchases-crm-downloads' )( {
			component: d.default,
		} )
	)
);
