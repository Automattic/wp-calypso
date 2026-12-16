import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { CRM_DOWNLOADS_SEGMENT } from '../../../../../agency/marketplace/paths';
import { marketplacePurchasesRoute } from '../../route';

// `/purchases/crm-downloads/$licenseKey` – Jetpack CRM extension downloads
export const marketplacePurchasesCrmDownloadsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'CRM downloads' ),
			},
		],
	} ),
	getParentRoute: () => marketplacePurchasesRoute,
	path: `${ CRM_DOWNLOADS_SEGMENT }/$licenseKey`,
} ).lazy( () =>
	import( '../../../../../agency/marketplace/purchases/crm-downloads' ).then( ( d ) =>
		createLazyRoute( 'marketplace-purchases-crm-downloads' )( {
			component: d.default,
		} )
	)
);
