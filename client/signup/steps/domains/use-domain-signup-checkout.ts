import { browserLocation } from '@automattic/calypso-url';
import { useCallback, useEffect } from 'react';
import { withLocale } from 'calypso/landing/stepper/declarative-flow/helpers/with-locale';
import { getDomainRegistrations } from 'calypso/lib/cart-values/cart-items';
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
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

interface DomainSignupCheckoutOptions {
	/** Whether this search can continue to single-page signup. Anything else does nothing. */
	isEnabled: boolean;
	/** Signed-in buyers keep the usual checkout. */
	isLoggedIn: boolean;
	flowName: string;
	stepName: string;
	/** The locale in the address. */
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

const getSignedOutCart = () => cartManagerClient.forCartKey( 'no-user' ).getState().responseCart;

/** Keeps the picks for this tab, with the cart's coupon. Returns whether they were saved. */
function savePicks( products: MinimalRequestCartProduct[] ) {
	const { coupon, is_coupon_applied } = getSignedOutCart();
	return saveDomainSignupCart( products, is_coupon_applied ? coupon : '' );
}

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
			// A cart that failed to load also counts as pending.
			if ( ! manager.getState().isPendingUpdate ) {
				savePicks( getDomainRegistrations( getSignedOutCart() ) );
			}
		};

		const restorePicks = async () => {
			const saved = readDomainSignupCart();
			await manager.fetchInitialCart();
			if ( isActive && saved && ! getDomainRegistrations( getSignedOutCart() ).length ) {
				// Started together, the cart sends both in one request.
				await Promise.all( [
					manager.actions.replaceProductsInCart( saved.products ),
					saved.coupon && manager.actions.applyCoupon( saved.coupon ),
				] );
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
			if ( ! savePicks( domainCart ) ) {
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
