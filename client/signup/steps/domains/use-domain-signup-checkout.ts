import { browserLocation } from '@automattic/calypso-url';
import { useCallback, useEffect } from 'react';
import { withLocale } from 'calypso/landing/stepper/declarative-flow/helpers/with-locale';
import {
	forgetDomainSignupCart,
	hasDomainSignupProducts,
	readDomainSignupCart,
	saveDomainSignupCart,
} from 'calypso/lib/domain-signup-cart';
import { addQueryArgs } from 'calypso/lib/url';
import { cartManagerClient } from 'calypso/my-sites/checkout/cart-manager-client';
import {
	clearSignupDestinationCookie,
	setSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';
import { getStepUrl } from 'calypso/signup/utils';
import type { MinimalRequestCartProduct, ShoppingCartManager } from '@automattic/shopping-cart';

interface DomainSignupCheckoutOptions {
	/** Whether this search can continue to single-page signup. Anything else does nothing. */
	isEnabled: boolean;
	/** Signed-in buyers keep the usual checkout. */
	isLoggedIn: boolean;
	flowName: string;
	stepName: string;
	/** The locale in the address. Empty when signed in, where the account has its own. */
	locale: string;
	query?: string;
	coupon?: string;
	/** The `ref` in the address, which checkout passes on. */
	referrer?: string;
}

function getCheckoutUrl( {
	flowName,
	stepName,
	locale,
	query,
	coupon,
	referrer,
}: Omit< DomainSignupCheckoutOptions, 'isEnabled' | 'isLoggedIn' > ) {
	const searchUrl = getStepUrl( flowName, stepName, '', locale, {
		...( query && { new: query, search: 'yes' } ),
		...( coupon && { coupon } ),
		...( referrer && { ref: referrer } ),
		skippedCheckout: 1,
	} );
	return addQueryArgs(
		{
			isDomainOnly: 1,
			checkout_redesign: 'signup',
			...( referrer && { ref: referrer } ),
			...( coupon && { coupon } ),
			// The picks are kept for this origin, which on Calypso Live isn't the configured hostname.
			checkoutBackUrl: window.location.origin + searchUrl,
		},
		withLocale( '/checkout/no-site', locale )
	);
}

const getDomains = ( manager: ShoppingCartManager ) => {
	const { products } = manager.getState().responseCart;
	return products.filter( ( product ) => product.is_domain_registration );
};

/**
 * Takes the domain search's picks to single-page signup, and brings them back.
 *
 * A signed-out cart only lives in memory, so the picks are also kept for this
 * tab (see `domain-signup-cart`). They follow the cart here, so checkout never
 * opens with domains the buyer has since removed.
 *
 * Returns a function that opens checkout with the given domains. It returns
 * false, and leaves them to the usual checkout, when they need it or when the
 * browser won't store them.
 */
export function useDomainSignupCheckout( {
	isEnabled,
	isLoggedIn,
	flowName,
	stepName,
	locale,
	query,
	coupon,
	referrer,
}: DomainSignupCheckoutOptions ): ( domainCart: MinimalRequestCartProduct[] ) => boolean {
	useEffect( () => {
		if ( ! isEnabled ) {
			return;
		}
		if ( isLoggedIn ) {
			// They signed in after picking, so the account's cart has the picks now. Going
			// forward to checkout must not bring older ones back.
			forgetDomainSignupCart();
			return;
		}
		const manager = cartManagerClient.forCartKey( 'no-user' );
		let isActive = true;
		let unsubscribe: ( () => void ) | undefined;

		const keepPicks = () => {
			const { isPendingUpdate, loadingError, responseCart } = manager.getState();
			if ( ! isPendingUpdate && ! loadingError ) {
				saveDomainSignupCart(
					getDomains( manager ),
					responseCart.is_coupon_applied ? responseCart.coupon : ''
				);
			}
		};

		const restorePicks = async () => {
			const saved = readDomainSignupCart();
			await manager.fetchInitialCart();
			if ( isActive && saved && ! getDomains( manager ).length ) {
				await manager.actions.replaceProductsInCart( saved.products );
				if ( saved.coupon ) {
					await manager.actions.applyCoupon( saved.coupon );
				}
			}
		};

		restorePicks()
			.catch( () => {
				// CartMessages shows the error.
			} )
			.finally( () => {
				if ( isActive ) {
					unsubscribe = manager.subscribe( keepPicks );
				}
			} );

		return () => {
			isActive = false;
			unsubscribe?.();
		};
	}, [ isEnabled, isLoggedIn ] );

	return useCallback(
		( domainCart ) => {
			if ( ! isEnabled || isLoggedIn || ! hasDomainSignupProducts( domainCart ) ) {
				return false;
			}
			const { responseCart } = cartManagerClient.forCartKey( 'no-user' ).getState();
			const isSaved = saveDomainSignupCart(
				domainCart,
				responseCart.is_coupon_applied ? responseCart.coupon : ''
			);
			if ( ! isSaved ) {
				return false;
			}

			// Left by another signup in this browser, they would choose this purchase's thank-you page.
			clearSignupDestinationCookie();
			setSignupCompleteFlowName( flowName );
			browserLocation.assign(
				getCheckoutUrl( { flowName, stepName, locale, query, coupon, referrer } )
			);
			return true;
		},
		[ isEnabled, isLoggedIn, flowName, stepName, locale, query, coupon, referrer ]
	);
}
