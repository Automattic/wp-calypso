import { queryClient, userPurchasesQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../../../../../app/router/redirect';
import {
	SITE_ACTION_TITLES,
	getEligiblePurchases,
	isSiteAction,
	type SiteAction,
} from '../../../../../../../../billing/site-actions/constants';
import { getRenewUrlForPurchases } from '../../../../../../../../utils/purchase';
import { purchasesRoute } from '../../../route';
import { cancelPurchaseRoute } from '../../cancel/route';
import { purchaseSettingsRoute } from '../../route';

export const siteActionsRoute = createRoute( {
	head: ( { params } ) => ( {
		meta: [
			{
				title: isSiteAction( params.action ) ? SITE_ACTION_TITLES[ params.action ] : '',
			},
		],
	} ),
	getParentRoute: () => purchaseSettingsRoute,
	path: 'site-actions/$action',
	parseParams: ( { action } ): { action: SiteAction } => ( {
		action: action as SiteAction,
	} ),
	stringifyParams: ( { action } ) => ( { action } ),
	beforeLoad: ( { params } ) => {
		if ( ! isSiteAction( params.action ) ) {
			throw dashboardRedirect( {
				to: purchaseSettingsRoute.fullPath,
				params: { purchaseId: params.purchaseId },
			} );
		}
	},
	loader: async ( { parentMatchPromise, params: { action } } ) => {
		const parentMatch = await parentMatchPromise;
		const purchase = parentMatch.loaderData?.purchase;
		if ( ! purchase ) {
			throw dashboardRedirect( { to: purchasesRoute.fullPath } );
		}

		const allPurchases = await queryClient.ensureQueryData( userPurchasesQuery() );
		const eligiblePurchases = getEligiblePurchases( allPurchases, purchase, action as SiteAction );

		if ( purchase.is_attached_to_holding_site || eligiblePurchases.length <= 1 ) {
			if ( action === 'renew' ) {
				throw dashboardRedirect( { href: getRenewUrlForPurchases( [ purchase ] ) } );
			}

			let intent: 'cancel' | 'remove' | 'auto-renew' = 'cancel';
			if ( action === 'remove' ) {
				intent = 'remove';
			} else if ( action === 'auto-renew' ) {
				intent = 'auto-renew';
			}
			throw dashboardRedirect( {
				to: cancelPurchaseRoute.fullPath,
				params: { purchaseId: String( purchase.ID ) },
				search: { intent },
			} );
		}

		return { action };
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'site-level-actions' )( { component: d.default } ) )
);
