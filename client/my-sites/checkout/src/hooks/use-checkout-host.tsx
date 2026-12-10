import { createContext, useContext, useMemo, type PropsWithChildren, type ReactNode } from 'react';
import type { User } from '@automattic/api-core';
import type { CartKey } from '@automattic/shopping-cart';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

/**
 * Where checkout sends the buyer when they leave the page for a while, like to
 * pay with a redirect payment method or to log in, and where they come back.
 */
export interface CheckoutReturnUrls {
	/**
	 * Returns the address of the page checkout is on, as it is now: where to
	 * come back to when a payment is cancelled or after logging in. It's a
	 * function because the address can change after checkout loads (Calypso
	 * puts a new Akismet quantity in it; see `useCheckoutQuantityChange()`).
	 */
	getCheckoutUrl: () => string;
	/**
	 * The origin of the WordPress.com page that waits for an order to finish
	 * (`/checkout/thank-you/:site/pending/:orderId`), or `null` when the app
	 * checkout runs in serves it at the checkout page's own origin. With `null`,
	 * checkout can go there without reloading the page.
	 */
	pendingPageOrigin: string | null;
}

/**
 * What the flow that sent the buyer to checkout, like onboarding, tells it
 * about the visit. Calypso flows pass most of this in the checkout URL's query.
 */
export interface CheckoutSignupFlow {
	/** The name of the flow, like `onboarding`, or `null` if it didn't give one. */
	name: string | null;
	/** Whether checkout is part of signup, so the new site isn't ready to show yet. */
	isSignup: boolean;
	/** Which of the flow's steps checkout is, to show a step counter. */
	steps: { current: number; total: number } | null;
	/**
	 * The affiliate onboarding flow the buyer came from, if any. The
	 * affiliate's coupon is already applied, so checkout labels it as theirs
	 * and hides the coupon field. `onboarding-affiliate`, which includes the
	 * unified flow with `source=affiliate`, also turns off presales chat.
	 */
	affiliateFlow: 'onboarding-affiliate' | 'onboarding-unified' | null;
}

/**
 * What the buyer asked for when they chose to leave checkout without paying.
 * The host decides where that takes them.
 */
export interface CheckoutLeaveRequest {
	/**
	 * The onboarding step the buyer picked in the progress indicator, to go back
	 * to that step rather than wherever closing checkout goes.
	 */
	step?: 'domains' | 'plans';
	/** Whether the cart is empty now, because the buyer emptied it or removed its last product. */
	hasClearedCart: boolean;
}

/**
 * The product in the cart and its quantity, like after the buyer picks a
 * number of sites for Akismet.
 */
export interface CheckoutQuantityChange {
	productSlug: string;
	/** The new quantity, or `null` for a product without one. */
	quantity: number | null;
}

/**
 * A message checkout wants to show the buyer, like a payment error or a cart
 * error.
 */
export interface CheckoutNotice {
	/**
	 * Identifies the notice, so that a new notice with the same ID replaces it
	 * rather than stacking, and so that `removeNotice()` can take it away.
	 */
	id?: string;
	status: 'error' | 'success' | 'info';
	content: ReactNode;
	/** How long to show the notice, in milliseconds, or until the buyer dismisses it if not set. */
	duration?: number;
	/** Whether to keep showing the notice after the page changes, like a cart error. */
	isPersistent?: boolean;
	/**
	 * Whether a screen reader should announce the notice right away, rather
	 * than when the buyer is idle, like when a click on the pay button did
	 * nothing because a field is invalid.
	 */
	isUrgent?: boolean;
}

/**
 * How checkout shows the buyer notices (see `CheckoutNotice`).
 */
export interface CheckoutNotices {
	showNotice: ( notice: CheckoutNotice ) => void;
	removeNotice: ( id: string ) => void;
}

interface CheckoutHost extends CheckoutReturnUrls {
	cartKey: CartKey;
	siteId: number | null;
	user: User | null;
	sitelessCheckoutType: SitelessCheckoutType | null;
	isGiftPurchase: boolean;
	isAgencyPurchase: boolean;
	signupFlow: CheckoutSignupFlow | null;
	canChangePlan: boolean;
	onLeave: ( request: CheckoutLeaveRequest ) => void;
	logOut: ( redirectTo: string ) => void;
	onQuantityChange: ( change: CheckoutQuantityChange ) => void;
	notices: CheckoutNotices;
}

const CheckoutHostContext = createContext< CheckoutHost | null >( null );

/**
 * Provides what the page hosting checkout knows and checkout needs: the key of
 * the cart, the site the purchase is for, the logged-in user, what kind of
 * checkout this is (its siteless type, and whether it's a gift or an agency's
 * own purchase), the flow that sent the buyer (see `CheckoutSignupFlow`), the
 * URLs to send the buyer back to (see `CheckoutReturnUrls`), whether the buyer
 * can go back to pick another plan (see `useCanChangePlan()`), what happens
 * when the buyer leaves (see `useCheckoutLeave()`), how to log them out (see
 * `useCheckoutLogOut()`), what to do when a quantity changes (see
 * `useCheckoutQuantityChange()`) and how to show notices (see
 * `useCheckoutNotices()`).
 *
 * The host decides these; checkout does not work them out itself. Before,
 * checkout read them from Calypso's Redux store (the selected site and the
 * current user) and from `window.location` (through `useCartKey()` and checks
 * of the path, like `/checkout/akismet/` or `/gift/`), which tied it to the
 * Calypso page it was on. That breaks when checkout is rendered
 * somewhere else, like a modal on another page or a client without Calypso's
 * Redux store: hosts like `PurchaseModal` have had to dispatch
 * `setSelectedSiteId` just so checkout would see the right site and cart.
 *
 * `CheckoutMain` renders this provider from its props. Anything else that
 * renders checkout components outside `CheckoutMain` (the checkout masterbar,
 * `PurchaseModal`) must render this provider itself.
 */
export function CheckoutHostProvider( {
	cartKey,
	siteId,
	user,
	sitelessCheckoutType,
	isGiftPurchase,
	isAgencyPurchase,
	getCheckoutUrl,
	pendingPageOrigin,
	signupFlow,
	canChangePlan,
	onLeave,
	logOut,
	onQuantityChange,
	notices,
	children,
}: PropsWithChildren<
	CheckoutReturnUrls & {
		cartKey: CartKey;
		siteId: number | null | undefined;
		user: User | null | undefined;
		sitelessCheckoutType: SitelessCheckoutType | undefined;
		isGiftPurchase: boolean | undefined;
		isAgencyPurchase: boolean | undefined;
		signupFlow: CheckoutSignupFlow | null;
		canChangePlan?: boolean;
		onLeave: ( request: CheckoutLeaveRequest ) => void;
		logOut: ( redirectTo: string ) => void;
		onQuantityChange: ( change: CheckoutQuantityChange ) => void;
		notices: CheckoutNotices;
	}
> ) {
	const value = useMemo(
		() => ( {
			cartKey,
			siteId: siteId || null,
			user: user ?? null,
			sitelessCheckoutType: sitelessCheckoutType ?? null,
			isGiftPurchase: isGiftPurchase ?? false,
			isAgencyPurchase: isAgencyPurchase ?? false,
			getCheckoutUrl,
			pendingPageOrigin,
			signupFlow,
			canChangePlan: canChangePlan ?? false,
			onLeave,
			logOut,
			onQuantityChange,
			notices,
		} ),
		[
			cartKey,
			siteId,
			user,
			sitelessCheckoutType,
			isGiftPurchase,
			isAgencyPurchase,
			getCheckoutUrl,
			pendingPageOrigin,
			signupFlow,
			canChangePlan,
			onLeave,
			logOut,
			onQuantityChange,
			notices,
		]
	);
	return <CheckoutHostContext.Provider value={ value }>{ children }</CheckoutHostContext.Provider>;
}

function useCheckoutHost(): CheckoutHost {
	const host = useContext( CheckoutHostContext );
	// Throws rather than guessing, because a guessed cart key or site would
	// quietly read or change the wrong cart or site.
	if ( ! host ) {
		throw new Error( 'Checkout hooks must be used inside a CheckoutHostProvider' );
	}
	return host;
}

/**
 * Returns the key of the cart that checkout is working on, as decided by the
 * page hosting checkout.
 *
 * Use this instead of `useCartKey()` in any code that checkout renders, so the
 * key always matches the cart the host gave to `CheckoutMain`. `useCartKey()`
 * works it out again from Redux and the URL, which can disagree with the host:
 * for example, A4A checkout uses its own site ID before the Redux selected site
 * is updated.
 */
export function useCheckoutCartKey(): CartKey {
	return useCheckoutHost().cartKey;
}

/**
 * Returns the ID of the site the purchase is for, or `null` for a siteless
 * purchase. In a logged-out checkout that creates a site before the
 * transaction, this is the new site once it exists.
 *
 * Use this instead of the Redux selected site in any code that checkout
 * renders.
 */
export function useCheckoutSiteId(): number | null {
	return useCheckoutHost().siteId;
}

/**
 * Returns the logged-in user, or `null` when checkout is logged out.
 *
 * Use this instead of the Redux current user in any code that checkout
 * renders.
 */
export function useCheckoutUser(): User | null {
	return useCheckoutHost().user;
}

/**
 * Returns the siteless checkout type the host gave checkout, like `'akismet'`
 * or `'a4a'`, or `null` for a checkout that isn't siteless.
 *
 * This is the type the host started checkout with. A renewal by subscription
 * ID starts with none, even when its product turns out to be, for example,
 * Akismet.
 *
 * Use this instead of checking the path, like `/checkout/akismet/`, in any code
 * that checkout renders.
 */
export function useCheckoutSitelessType(): SitelessCheckoutType | null {
	return useCheckoutHost().sitelessCheckoutType;
}

/**
 * Returns whether this checkout is someone buying a gift for another user's
 * site.
 *
 * Use this instead of checking the path for `/gift/` in any code that checkout
 * renders. It's known before the cart loads, unlike the cart's
 * `is_gift_purchase`.
 */
export function useIsGiftCheckout(): boolean {
	return useCheckoutHost().isGiftPurchase;
}

/**
 * Returns whether this checkout is an agency paying for its own cart from the
 * Automattic for Agencies dashboard, as opposed to an agency's client paying
 * for a referral, which is also an `'a4a'` siteless checkout.
 *
 * Use this instead of checking the path for `/checkout/agency/purchase` in any
 * code that checkout renders.
 */
export function useIsAgencyPurchase(): boolean {
	return useCheckoutHost().isAgencyPurchase;
}

/**
 * Returns whether leaving checkout with `step: 'plans'` takes the buyer
 * somewhere they can pick another plan. It's `false` unless the host says so:
 * Calypso says so when checkout has a valid back URL (see
 * `useValidCheckoutBackUrl()`).
 *
 * Check this before offering a way to change the plan, like the "Change plan"
 * button in the order summary.
 */
export function useCanChangePlan(): boolean {
	return useCheckoutHost().canChangePlan;
}

/**
 * Returns where checkout sends the buyer back to, as decided by the page
 * hosting checkout (see `CheckoutReturnUrls`).
 *
 * Use this instead of `window.location` in any code that checkout renders.
 */
export function useCheckoutReturnUrls(): CheckoutReturnUrls {
	const { getCheckoutUrl, pendingPageOrigin } = useCheckoutHost();
	return useMemo(
		() => ( { getCheckoutUrl, pendingPageOrigin } ),
		[ getCheckoutUrl, pendingPageOrigin ]
	);
}

/**
 * Returns what the flow that sent the buyer to checkout told it, or `null` if
 * no flow did (see `CheckoutSignupFlow`).
 *
 * Use this instead of reading the `flow`, `signup` or `steps_*` query
 * arguments or the Redux signup flow in any code that checkout renders.
 */
export function useCheckoutSignupFlow(): CheckoutSignupFlow | null {
	return useCheckoutHost().signupFlow;
}

/**
 * Returns the host's function to call when the buyer leaves checkout without
 * paying, like with the close button or by emptying the cart.
 *
 * The host decides where the buyer goes: Calypso picks a page from the
 * checkout URL's query and its route history, and a modal would just close.
 * Call this instead of navigating in any code that checkout renders.
 */
export function useCheckoutLeave(): ( request: CheckoutLeaveRequest ) => void {
	return useCheckoutHost().onLeave;
}

/**
 * Returns the host's function that logs the buyer out and then sends them to
 * `redirectTo`, like to log in to another account.
 *
 * The host decides how: Calypso also clears what it stored about the user.
 * Call this instead of building a logout URL in any code that checkout renders.
 */
export function useCheckoutLogOut(): ( redirectTo: string ) => void {
	return useCheckoutHost().logOut;
}

/**
 * Returns the host's function to call with the product in the cart and its
 * quantity. Checkout calls it when the cart loads and after every change to
 * the cart, so it can get the same product and quantity again, or a product
 * without a quantity (`null`) after the buyer switches products. The host
 * should treat each call as the cart as it is now, not as a change.
 *
 * The host decides what that changes outside checkout: Calypso puts the new
 * quantity in the URL of Akismet checkout, whose cart isn't saved, so that
 * reloading the page keeps it. Call this instead of changing the page's URL in
 * any code that checkout renders.
 */
export function useCheckoutQuantityChange(): ( change: CheckoutQuantityChange ) => void {
	return useCheckoutHost().onQuantityChange;
}

/**
 * Returns the host's functions to show the buyer a notice and to remove one
 * (see `CheckoutNotices`).
 *
 * The host decides where notices appear: Calypso shows them with its other
 * notices at the top of the page, and a modal would show them inside the
 * modal. Call these instead of dispatching Calypso's Redux notices in any code
 * that checkout renders.
 */
export function useCheckoutNotices(): CheckoutNotices {
	return useCheckoutHost().notices;
}
