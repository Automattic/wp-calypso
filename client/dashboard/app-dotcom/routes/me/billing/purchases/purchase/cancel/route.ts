import {
	plansQuery,
	productsQuery,
	purchaseCancelFeaturesQuery,
	queryClient,
	siteFeaturesQuery,
	sitePurchasesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	getPurchaseCancellationFlowType,
	getDisplayVariant,
	hasQueryableSite,
	CANCEL_FLOW_TYPE,
	type CancelIntent,
} from '../../../../../../../utils/purchase';
import { billingPurchaseRoute } from '../route';
import type { SnackbarBackTo } from '../../../../../../../app/snackbar-back-button';
import type { Purchase } from '@automattic/api-core';

type DomainBackTo = Extract< SnackbarBackTo, 'site-overview' | 'site-domains' >;

export const billingPurchaseCancelRoute = createRoute( {
	head: ( {
		loaderData,
	}: {
		loaderData?: {
			purchase?: Purchase;
			intent?: CancelIntent;
		};
	} ) => {
		// URL intent is authoritative; when absent, fall back to the flow-type
		// heuristic on the loaded purchase. Delegates to `getDisplayVariant` so
		// the tab title tracks the same cancel/remove decision the screen uses.
		const { purchase, intent = null } = loaderData ?? {};
		const flowType = purchase
			? getPurchaseCancellationFlowType( purchase )
			: CANCEL_FLOW_TYPE.CANCEL_AUTORENEW;
		const title =
			getDisplayVariant( intent, flowType ) === 'remove' ? __( 'Remove' ) : __( 'Cancel' );
		return {
			meta: [ { title } ],
		};
	},
	getParentRoute: () => billingPurchaseRoute,
	path: 'cancel',
	validateSearch: (
		search
	): {
		intent?: CancelIntent;
		additionalPurchaseIds?: string;
		back_to?: 'domain';
		domain_back_to?: DomainBackTo;
	} => {
		return {
			...( search.back_to === 'domain' ? { back_to: search.back_to } : {} ),
			...( search.back_to === 'domain' &&
			( search.domain_back_to === 'site-overview' || search.domain_back_to === 'site-domains' )
				? { domain_back_to: search.domain_back_to }
				: {} ),
			...( search.intent === 'cancel' ||
			search.intent === 'remove' ||
			search.intent === 'auto-renew'
				? { intent: search.intent }
				: {} ),
			...( typeof search.additionalPurchaseIds === 'string'
				? { additionalPurchaseIds: search.additionalPurchaseIds }
				: {} ),
		};
	},
	loaderDeps: ( { search } ) => ( { intent: search.intent } ),
	loader: async ( { parentMatchPromise, deps: { intent } } ) => {
		const parentMatch = await parentMatchPromise;
		const purchase = parentMatch.loaderData?.purchase;
		if ( ! purchase ) {
			return { purchase: undefined, intent };
		}
		await Promise.all( [
			...( hasQueryableSite( purchase )
				? [
						// `hasQueryableSite` only rules out holding sites. The owner can also
						// have been removed from a real site — a disconnected Jetpack site, or a
						// deleted one — and those requests 403. Load the flow without this data
						// rather than failing the whole route (SHILL-1442).
						queryClient.ensureQueryData( sitePurchasesQuery( purchase.blog_id ) ).catch( () => {} ),
						queryClient.ensureQueryData( siteFeaturesQuery( purchase.blog_id ) ).catch( () => {} ),
					]
				: [] ),
			queryClient.ensureQueryData( productsQuery() ),
			queryClient.ensureQueryData( plansQuery() ),
			queryClient.ensureQueryData( purchaseCancelFeaturesQuery( purchase.ID ) ),
		] );
		return { purchase, intent };
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-purchase-cancel' )( {
			component: d.default,
		} )
	)
);
