import { identifyUser } from '@automattic/calypso-analytics';
import { resolveDeviceTypeByViewPort } from '@automattic/viewport';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { forgetDomainSignupCart } from 'calypso/lib/domain-signup-cart';
import type { Receipt } from '@automattic/api-core';

/** The flow single-page signup reports, as its sites' `site_creation_flow` says. */
const FLOW = 'single-page-signup';
const DOMAIN_FLOW = 'single-page-signup-domains';

const PURCHASE_KEY = 'checkout-single-page-signup-purchase';

const recordedUserIds = new Set< number >();

/**
 * Tells the pending page, which can load after a redirect, that this tab paid in
 * single-page signup, and whether checkout created the buyer's account.
 */
export function rememberSignupPurchase( {
	isNewUser,
	isDomainSignup = false,
}: {
	isNewUser: boolean;
	isDomainSignup?: boolean;
} ) {
	try {
		const purchase = isNewUser ? 'new-user' : 'existing-user';
		window.sessionStorage.setItem(
			PURCHASE_KEY,
			isDomainSignup ? `domains-${ purchase }` : purchase
		);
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
	isDomainSignup = false,
}: {
	userId: number;
	username: string;
	email: string;
	isDomainSignup?: boolean;
} ) {
	if ( recordedUserIds.has( userId ) ) {
		return;
	}
	recordedUserIds.add( userId );
	identifyUser( { ID: userId, username, email } );
	recordTracksEvent( 'calypso_user_registration_complete', {
		flow: isDomainSignup ? DOMAIN_FLOW : FLOW,
		type: 'passwordless',
		device: resolveDeviceTypeByViewPort(),
	} );
}

/**
 * Records the events onboarding records when its signup completes, without its
 * Google Analytics and ad platforms' calls, for a plan this tab bought in
 * single-page signup. A buyer who was already signed in gets a new site, not a
 * new account. `receipt_id` matches it to the purchase's own event, which doesn't
 * say which checkout it came from.
 */
export function recordSignupComplete( receipt: Receipt ) {
	const purchase = getSignupPurchase();
	const isDomainSignup = purchase === 'domains-new-user' || purchase === 'domains-existing-user';
	const isNewUser = purchase === 'new-user' || purchase === 'domains-new-user';
	if ( isDomainSignup ) {
		const domains = receipt.items.filter( ( item ) => item.is_domain_registration );
		if ( ! domains.length || receipt.items.some( ( item ) => item.is_plan ) ) {
			return;
		}
		forgetSignupPurchase();
		forgetDomainSignupCart();
		recordTracksEvent( 'calypso_signup_complete', {
			flow: DOMAIN_FLOW,
			checkout_variant: 'single_page_signup_domains',
			receipt_id: receipt.id,
			blog_id: domains[ 0 ].site_id || undefined,
			is_new_user: isNewUser,
			is_new_site: false,
			has_cart_items: true,
			domain_product_slug: domains[ 0 ].wpcom_product_slug,
			domain_count: domains.length,
			intent: DOMAIN_FLOW,
			starting_point: DOMAIN_FLOW,
			framework: 'checkout',
		} );
		return;
	}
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
		checkout_variant: 'single_page_signup',
		receipt_id: receipt.id,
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
