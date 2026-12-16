import { identifyUser } from '@automattic/calypso-analytics';
import { resolveDeviceTypeByViewPort } from '@automattic/viewport';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { Receipt } from '@automattic/api-core';

/** The flow single-page signup reports, as its sites' `site_creation_flow` says. */
const FLOW = 'single-page-signup';

const PURCHASE_KEY = 'checkout-single-page-signup-purchase';

const recordedUserIds = new Set< number >();

/**
 * Tells the pending page, which can load after a redirect, that this tab paid in
 * single-page signup, and whether checkout created the buyer's account.
 */
export function rememberSignupPurchase( { isNewUser }: { isNewUser: boolean } ) {
	try {
		window.sessionStorage.setItem( PURCHASE_KEY, isNewUser ? 'new-user' : 'existing-user' );
	} catch {}
}

export function forgetSignupPurchase() {
	try {
		window.sessionStorage.removeItem( PURCHASE_KEY );
	} catch {}
}

/** What `rememberSignupPurchase` stored, if this tab paid in single-page signup. */
function getSignupPurchase() {
	try {
		return window.sessionStorage.getItem( PURCHASE_KEY );
	} catch {
		return null;
	}
}

/**
 * Ties the visitor's events so far to the account checkout just created, and
 * records the registration. Like onboarding's `recordRegistration`, without its
 * Google Analytics and ad platforms' calls. Once per account, so a retry after
 * a declined payment doesn't count again.
 */
export function recordSignupRegistration( {
	userId,
	username,
	email,
}: {
	userId: number;
	username: string;
	email: string;
} ) {
	if ( recordedUserIds.has( userId ) ) {
		return;
	}
	recordedUserIds.add( userId );
	identifyUser( { ID: userId, username, email } );
	recordTracksEvent( 'calypso_user_registration_complete', {
		flow: FLOW,
		type: 'passwordless',
		device: resolveDeviceTypeByViewPort(),
	} );
}

/**
 * Records the events onboarding records when its signup completes, without its
 * Google Analytics and ad platforms' calls, for a plan this tab bought in
 * single-page signup. A buyer who was already signed in gets a new site, not a
 * new account.
 */
export function recordSignupComplete( receipt: Receipt ) {
	const purchase = getSignupPurchase();
	const isNewUser = purchase === 'new-user';
	// A new account's site exists before the payment, so its receipt isn't 'unified'.
	if ( ! purchase || ( ! isNewUser && receipt.checkout_type !== 'unified' ) ) {
		return;
	}
	const plan = receipt.items.find( ( item ) => item.is_plan );
	if ( ! plan ) {
		return;
	}
	const domain = receipt.items.find( ( item ) => item.is_domain_registration );
	forgetSignupPurchase();
	recordTracksEvent( 'calypso_signup_complete', {
		flow: FLOW,
		blog_id: plan.site_id || undefined,
		is_new_user: isNewUser,
		is_new_site: true,
		has_cart_items: true,
		plan_product_slug: plan.wpcom_product_slug,
		domain_product_slug: domain?.wpcom_product_slug,
		intent: FLOW,
		starting_point: FLOW,
		framework: 'checkout',
	} );
	if ( isNewUser ) {
		recordTracksEvent( 'calypso_new_user_site_creation', {
			flow: FLOW,
			device: resolveDeviceTypeByViewPort(),
			framework: 'checkout',
		} );
	}
}
