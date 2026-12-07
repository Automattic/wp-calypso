import {
	isDotComPlan,
	isFreeHostingTrial,
	PLAN_ECOMMERCE,
	PLAN_FREE,
	PRODUCT_1GB_SPACE,
} from '@automattic/calypso-products';
import { AddOns } from '@automattic/data-stores';
import { getAddOn } from '@automattic/data-stores/src/add-ons/add-ons-list';
import { NEW_HOSTED_SITE_FLOW } from '@automattic/onboarding';
import { isPreselectablePlan, supportsStorageAddOn } from 'calypso/lib/signup/legacy-plan-flows';
import { isPlaygroundStoreRun } from './playground-woo-intent';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

type StorageAddOnSlug = ( typeof AddOns.STORAGE_ADD_ONS )[ number ];

function isStorageAddOnSlug( slug: string ): slug is StorageAddOnSlug {
	return ( AddOns.STORAGE_ADD_ONS as readonly string[] ).includes( slug );
}

/**
 * The plan named by `?plan=`, or null when it is absent or not one the legacy plan flows
 * preselected. Falling back to null keeps the plans grid as the graceful degradation, which
 * is what an unrecognised flow name already did on the `/start` side.
 *
 * The new-hosted-site flow accepts any of its valid non-trial plans instead of that allowlist.
 *
 * A store saved from the WooCommerce Playground names no plan but always buys Commerce: the
 * import needs a plan that runs WooCommerce.
 */
export function getPreselectedPlan( query: URLSearchParams, flow?: string ): string | null {
	const productSlug = query.get( 'plan' );

	if ( flow === NEW_HOSTED_SITE_FLOW ) {
		return productSlug &&
			isDotComPlan( { product_slug: productSlug } ) &&
			! isFreeHostingTrial( productSlug )
			? productSlug
			: null;
	}

	if ( isPlaygroundStoreRun( query ) ) {
		return PLAN_ECOMMERCE;
	}

	return productSlug && isPreselectablePlan( productSlug ) ? productSlug : null;
}

/**
 * The storage add-on named by `?storage=`, as a cart product.
 *
 * `feature_slug` is pinned to the 50GB add-on for every size — the quantity is what
 * distinguishes the tiers. Kept as-is so carts built here match the ones the legacy
 * `/start/business` flow built; worth a separate look, not a silent change.
 */
export function getPreselectedStorageAddOn(
	query: URLSearchParams
): MinimalRequestCartProduct | null {
	const plan = getPreselectedPlan( query );

	// `/setup/onboarding` is public, and this add-on on any other plan was never purchasable.
	if ( ! plan || ! supportsStorageAddOn( plan ) ) {
		return null;
	}

	const selectedStorage = query.get( 'storage' );

	if ( ! selectedStorage || ! isStorageAddOnSlug( selectedStorage ) ) {
		return null;
	}

	const addOn = getAddOn( selectedStorage );

	if ( ! addOn?.quantity ) {
		return null;
	}

	return {
		product_slug: PRODUCT_1GB_SPACE,
		quantity: addOn.quantity,
		volume: 1,
		extra: { feature_slug: AddOns.ADD_ON_50GB_STORAGE },
	};
}

/**
 * Whether this visit passes the plans grid by. Both halves are required: the query is the one
 * that decides, because `planCartItem` is persisted and a leftover from an old session would
 * send an ordinary visitor past the grid; the cart then has to agree, because a plan is seeded
 * on entry alone and a deep link to a later step still has one to ask for.
 */
export function shouldSkipPlansStep(
	query: URLSearchParams,
	planCartItem: MinimalRequestCartProduct | null | undefined,
	flow?: string
): boolean {
	const plan = getPreselectedPlan( query, flow );

	// Free never enters the cart, since any plan there sends site creation to checkout.
	if ( isPreselectedFreePlan( query, flow ) ) {
		return ! planCartItem;
	}

	return !! plan && planCartItem?.product_slug === plan;
}

/**
 * Whether onboarding was asked to preselect Free. The new-hosted-site flow keeps its own
 * handling of `?plan=`, which never treats Free specially.
 */
export function isPreselectedFreePlan( query: URLSearchParams, flow?: string ): boolean {
	return flow !== NEW_HOSTED_SITE_FLOW && getPreselectedPlan( query, flow ) === PLAN_FREE;
}
