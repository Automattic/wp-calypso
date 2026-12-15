import {
	domainQuery,
	productsQuery,
	purchaseQuery,
	queryClient,
	siteBySlugQuery,
	siteMediaStorageQuery,
	wpcomGiftQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../../../app/router/redirect';
import {
	getTitleForDisplay,
	isDotcomPlan,
	isGiftedPlanPurchase,
} from '../../../../../../utils/purchase';
import { billingPurchasesRoute } from '../route';
import type { Purchase } from '@automattic/api-core';

export const billingPurchaseRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { purchase: Purchase } } ) => ( {
		meta: [
			{
				title: loaderData && getTitleForDisplay( loaderData.purchase ),
			},
		],
	} ),
	getParentRoute: () => billingPurchasesRoute,
	beforeLoad: async ( { location, params } ) => {
		if (
			! /\/(payment-method\/change|move|cancel|site-actions\/[^/]+)\/?$/.test( location.pathname )
		) {
			return;
		}
		const purchase = await queryClient
			.ensureQueryData( purchaseQuery( parseInt( params.purchaseId ) ) )
			.catch( () => undefined );
		if ( purchase && isGiftedPlanPurchase( purchase ) ) {
			throw dashboardRedirect( {
				to: billingPurchaseRoute.fullPath,
				params,
				replace: true,
			} );
		}
	},
	loader: async ( { params: { purchaseId } } ) => {
		const purchase = await queryClient.ensureQueryData( purchaseQuery( parseInt( purchaseId ) ) );
		return {
			purchase,
		};
	},
	path: '$purchaseId',
	validateSearch: (
		search
	): {
		refunded?: true;
		upgraded?: true;
		cancelled?: true;
		downgraded?: true;
		plan_changed?: true;
		delayed_downgrade_scheduled?: true;
		intent?: 'auto-renew';
	} => {
		const isRefunded = search.refunded === true || search.refunded === 'true';
		const isUpgraded = search.upgraded === true || search.upgraded === 'true';
		const isCancelled = search.cancelled === true || search.cancelled === 'true';
		const isDowngraded = search.downgraded === true || search.downgraded === 'true';
		const isPlanChanged = search.plan_changed === true || search.plan_changed === 'true';
		const isDelayedDowngradeScheduled =
			search.delayed_downgrade_scheduled === true || search.delayed_downgrade_scheduled === 'true';
		const intent = search.intent === 'auto-renew' ? ( 'auto-renew' as const ) : undefined;
		return {
			...( isRefunded ? { refunded: true } : {} ),
			...( isUpgraded ? { upgraded: true } : {} ),
			...( isCancelled ? { cancelled: true } : {} ),
			...( isDowngraded ? { downgraded: true } : {} ),
			...( isPlanChanged ? { plan_changed: true } : {} ),
			...( isDelayedDowngradeScheduled ? { delayed_downgrade_scheduled: true } : {} ),
			...( intent ? { intent } : {} ),
		};
	},
} );

export const billingPurchaseIndexRoute = createRoute( {
	getParentRoute: () => billingPurchaseRoute,
	path: '/',
	loader: async ( { params: { purchaseId } } ) => {
		const purchase = await queryClient.ensureQueryData( purchaseQuery( parseInt( purchaseId ) ) );

		if ( isGiftedPlanPurchase( purchase ) ) {
			await queryClient.ensureQueryData( wpcomGiftQuery( purchase.blog_id ) ).catch( () => {} );
			return;
		}

		// Preload site and storage data for wpcom plans
		if ( purchase.site_slug && purchase.blog_id && ! purchase.is_attached_to_holding_site ) {
			await Promise.all( [
				queryClient.ensureQueryData( siteBySlugQuery( purchase.site_slug ) ).catch( () => {
					// Some sites cannot be reached; like disconnected Jetpack sites. We can safely ignore those.
				} ),
				isDotcomPlan( purchase )
					? queryClient.ensureQueryData( siteMediaStorageQuery( purchase.blog_id ) ).catch( () => {
							// Error gets logged at ErrorBoundary.
						} )
					: undefined,
			] );
		}

		// Preload domain data to avoid layout shift for the "Attach to a site" card
		if ( purchase.meta && purchase.is_domain ) {
			await queryClient.ensureQueryData( domainQuery( purchase.meta ) ).catch( () => {} );
		}

		// Jetpack upgrades go through the store only once Pro is known to be on sale.
		if ( purchase.is_jetpack_plan_or_product ) {
			queryClient.prefetchQuery( productsQuery() );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-purchase-index' )( {
			component: d.default,
		} )
	)
);
