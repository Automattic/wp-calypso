/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import {
	forgetSignupPurchase,
	recordSignupComplete,
	recordSignupRegistration,
	rememberSignupPurchase,
} from '../lib/single-page-signup-tracks';
import type { Receipt } from '@automattic/api-core';

const recordTracksEvent = vi.fn();
const identifyUser = vi.fn();
vi.mock( 'calypso/lib/analytics/tracks', () => ( {
	recordTracksEvent: ( ...args: unknown[] ) => recordTracksEvent( ...args ),
} ) );
vi.mock( '@automattic/calypso-analytics', () => ( {
	identifyUser: ( ...args: unknown[] ) => identifyUser( ...args ),
} ) );
vi.mock( '@automattic/viewport', () => ( { resolveDeviceTypeByViewPort: () => 'desktop' } ) );

const receipt = {
	checkout_type: 'unified',
	items: [
		{ is_plan: true, site_id: 123, wpcom_product_slug: 'value_bundle-3y' },
		{ is_domain_registration: true, site_id: 123, wpcom_product_slug: 'dotcom_domain' },
	],
} as unknown as Receipt;

beforeEach( () => {
	vi.clearAllMocks();
	window.sessionStorage.clear();
} );

it( 'identifies the new user and records the registration once', () => {
	const account = { userId: 42, username: 'quietharbor', email: 'a@example.com' };
	recordSignupRegistration( account );
	recordSignupRegistration( account );
	expect( identifyUser ).toHaveBeenCalledTimes( 1 );
	expect( identifyUser ).toHaveBeenCalledWith( {
		ID: 42,
		username: 'quietharbor',
		email: 'a@example.com',
	} );
	expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
	expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_user_registration_complete', {
		flow: 'single-page-signup',
		type: 'passwordless',
		device: 'desktop',
	} );
} );

it( 'records a new account’s completed signup once, with the plan, domain and site', () => {
	// The account's site exists before the payment, so the server doesn't call the checkout unified.
	const newAccountReceipt = { ...receipt, checkout_type: 'default' };
	rememberSignupPurchase( { isNewUser: true } );
	recordSignupComplete( newAccountReceipt );
	recordSignupComplete( newAccountReceipt );
	expect( recordTracksEvent.mock.calls ).toEqual( [
		[
			'calypso_signup_complete',
			expect.objectContaining( {
				flow: 'single-page-signup',
				blog_id: 123,
				is_new_user: true,
				plan_product_slug: 'value_bundle-3y',
				domain_product_slug: 'dotcom_domain',
			} ),
		],
		[
			'calypso_new_user_site_creation',
			{ flow: 'single-page-signup', device: 'desktop', framework: 'checkout' },
		],
	] );
} );

it( 'records a signed-in buyer’s signup as a new site, not a new account', () => {
	rememberSignupPurchase( { isNewUser: false } );
	recordSignupComplete( receipt );
	expect( recordTracksEvent.mock.calls ).toEqual( [
		[
			'calypso_signup_complete',
			expect.objectContaining( {
				flow: 'single-page-signup',
				is_new_user: false,
				is_new_site: true,
			} ),
		],
	] );
} );

it( 'records no signup for a purchase made anywhere else', () => {
	recordSignupComplete( receipt );
	rememberSignupPurchase( { isNewUser: false } );
	recordSignupComplete( { ...receipt, checkout_type: 'default' } );
	rememberSignupPurchase( { isNewUser: true } );
	forgetSignupPurchase();
	recordSignupComplete( receipt );
	expect( recordTracksEvent ).not.toHaveBeenCalled();
} );
