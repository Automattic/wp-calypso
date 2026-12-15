import { identifyUser } from '@automattic/calypso-analytics';
import { resolveDeviceTypeByViewPort } from '@automattic/viewport';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import {
	SINGLE_PAGE_SIGNUP_VARIANT,
	readCheckoutVariantPurchase,
	rememberCheckoutVariantPurchase,
} from './checkout-variant-tracks';
import type { Receipt } from '@automattic/api-core';

/** The flow single-page signup reports, as its sites' `site_creation_flow` says. */
export const SINGLE_PAGE_SIGNUP_FLOW = 'single-page-signup';

const recordedUserIds = new Set< number >();

/**
 * When single-page signup's checkout creates the account: ties this visitor's
 * events so far to the new user, and records the registration, as
 * onboarding's sign-up form does (`recordRegistration`) but without its
 * Google Analytics and ad platforms' calls. Once per account: a retry after a
 * declined payment creates nothing new.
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
		flow: SINGLE_PAGE_SIGNUP_FLOW,
		type: 'passwordless',
		device: resolveDeviceTypeByViewPort(),
	} );
}

/**
 * Once a single-page signup purchase is complete (the pending page): the
 * events onboarding records when its signup completes, so signup reports count
 * it, without their Google Analytics and ad platforms' calls. Only for a
 * receipt from a signed-out plan checkout that this tab paid with single-page
 * signup, and once.
 */
export function recordCheckoutVariantSignupComplete( receipt: Receipt ) {
	const purchase = readCheckoutVariantPurchase();
	if (
		! purchase ||
		purchase.isRecorded ||
		purchase.variant !== SINGLE_PAGE_SIGNUP_VARIANT ||
		receipt.checkout_type !== 'unified'
	) {
		return;
	}
	const plan = receipt.items.find( ( item ) => item.is_plan );
	if ( ! plan ) {
		return;
	}
	const domain = receipt.items.find( ( item ) => item.is_domain_registration );
	rememberCheckoutVariantPurchase( { ...purchase, isRecorded: true } );
	recordTracksEvent( 'calypso_signup_complete', {
		flow: SINGLE_PAGE_SIGNUP_FLOW,
		blog_id: plan.site_id || undefined,
		is_new_user: true,
		is_new_site: true,
		has_cart_items: true,
		plan_product_slug: plan.wpcom_product_slug,
		domain_product_slug: domain?.wpcom_product_slug,
		intent: SINGLE_PAGE_SIGNUP_FLOW,
		starting_point: SINGLE_PAGE_SIGNUP_FLOW,
		framework: 'checkout',
	} );
	recordTracksEvent( 'calypso_new_user_site_creation', {
		flow: SINGLE_PAGE_SIGNUP_FLOW,
		device: resolveDeviceTypeByViewPort(),
		framework: 'checkout',
	} );
}
