import { createRequestCartProduct } from '@automattic/shopping-cart';
import { useCallback, useRef, useState } from 'react';
import {
	forgetDomainSignupCart,
	readDomainSignupCart,
	saveDomainSignupCart,
} from 'calypso/lib/domain-signup-cart';
import { hasSignupProducts } from './signup-plans';
import type { RequestCartProduct, ResponseCart } from '@automattic/shopping-cart';

const STORAGE_KEY = 'checkout-redesign-signup-cart';

interface SavedCart {
	/** The product in the checkout address the cart was opened with. */
	productAlias: string;
	products: RequestCartProduct[];
	coupon: string;
}

/** Domains have a product for each ending (`dotblog_domain`), so the slug alone doesn't tell them. */
type StoredProduct = RequestCartProduct & { is_domain_registration: boolean };

function readSavedCart( productAlias: string ): SavedCart | undefined {
	try {
		const saved = JSON.parse( window.sessionStorage.getItem( STORAGE_KEY ) ?? 'null' );
		if (
			saved?.productAlias !== productAlias ||
			! Array.isArray( saved.products ) ||
			! saved.products.length
		) {
			return undefined;
		}
		// This throws for a product without a slug, so a damaged cart is ignored whole.
		const products: RequestCartProduct[] = saved.products.map( createRequestCartProduct );
		if (
			! hasSignupProducts( saved.products ) ||
			products.some(
				( { extra } ) =>
					extra.isGiftPurchase ||
					extra.purchaseType === 'renewal' ||
					extra.domain_bundle_group_id ||
					extra.mergeIdenticalItems
			)
		) {
			return undefined;
		}
		return {
			productAlias,
			products,
			coupon: typeof saved.coupon === 'string' ? saved.coupon : '',
		};
	} catch {
		return undefined;
	}
}

function forgetSavedCart() {
	try {
		window.sessionStorage.removeItem( STORAGE_KEY );
	} catch {}
}

function saveCart( productAlias: string, responseCart: ResponseCart ) {
	const products = responseCart.products
		// A mailbox's product holds the buyer's email addresses, which aren't ours to store.
		.filter( ( { extra } ) => ! extra?.email_users && ! extra?.google_apps_users )
		.map( ( product ): StoredProduct => ( {
			...createRequestCartProduct( product ),
			is_domain_registration: product.is_domain_registration,
		} ) );
	if ( ! products.length ) {
		forgetSavedCart();
		return;
	}
	const saved: SavedCart & { products: StoredProduct[] } = {
		productAlias,
		products,
		coupon: responseCart.is_coupon_applied ? responseCart.coupon : '',
	};
	try {
		window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( saved ) );
	} catch {}
}

/**
 * Whether this page load is a refresh, or the browser's Back or Forward, as
 * opposed to arriving by a link. Arriving from the pricing page is a fresh
 * pick: its term is the one to show, not one saved from an earlier visit.
 */
function isReturningToPage() {
	try {
		const [ entry ] = window.performance.getEntriesByType(
			'navigation'
		) as PerformanceNavigationTiming[];
		return entry?.type === 'reload' || entry?.type === 'back_forward';
	} catch {
		return false;
	}
}

/**
 * Keeps a signup's cart through a refresh, and through signing in. The server
 * can't return a logged-out cart, so without this a refresh starts over from
 * the product in the address: the term goes back to the default and the domain
 * is lost. Signing in from the email field's link moves to the account's own
 * cart, which would lose them the same way.
 *
 * It remembers the products and the coupon, never contact or payment details,
 * for this tab only, and only for the same product in the address. It's brought
 * back on a refresh, Back and Forward, or the way back from signing in, not
 * when a link opens checkout again. Emptying the cart or buying it forgets it.
 */
export function useSignupCartMemory( {
	isEnabled,
	productAlias,
	isUserComingFromLoginForm,
}: {
	/** Whether this is single-page signup. Anything else reads and saves nothing. */
	isEnabled: boolean;
	productAlias: string | null | undefined;
	/** Whether checkout opened from its sign-in link (`flow=coming_from_login`). */
	isUserComingFromLoginForm: boolean;
} ) {
	const alias = isEnabled ? productAlias : undefined;
	const [ savedCart ] = useState( () =>
		alias && ( isUserComingFromLoginForm || isReturningToPage() )
			? readSavedCart( alias )
			: undefined
	);
	const isForgotten = useRef( false );

	const rememberCart = useCallback(
		( responseCart: ResponseCart ) => {
			if ( alias && ! isForgotten.current ) {
				saveCart( alias, responseCart );
			}
		},
		[ alias ]
	);
	const forgetCart = useCallback( () => {
		if ( alias ) {
			isForgotten.current = true;
			forgetSavedCart();
		}
	}, [ alias ] );

	return {
		savedCart: alias === savedCart?.productAlias ? savedCart : undefined,
		rememberCart,
		forgetCart,
	};
}

/**
 * The same for a signup with domains and no plan, whose cart the domain search
 * hands over in the tab. The address names no products, so it's brought back
 * however checkout was opened.
 */
export function useDomainSignupCartMemory( isEnabled: boolean ) {
	const [ savedCart ] = useState( () => ( isEnabled ? readDomainSignupCart() : undefined ) );
	const isForgotten = useRef( false );

	const rememberCart = useCallback(
		( responseCart: ResponseCart ) => {
			if ( isEnabled && ! isForgotten.current ) {
				saveDomainSignupCart(
					responseCart.products,
					responseCart.is_coupon_applied ? responseCart.coupon : ''
				);
			}
		},
		[ isEnabled ]
	);
	const forgetCart = useCallback( () => {
		if ( isEnabled ) {
			isForgotten.current = true;
			forgetDomainSignupCart();
		}
	}, [ isEnabled ] );

	return { savedCart, rememberCart, forgetCart };
}
