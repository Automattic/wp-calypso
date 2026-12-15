/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import {
	SINGLE_PAGE_SIGNUP_VARIANT,
	getCheckoutVariantTracksProps,
	rememberCheckoutVariantPurchase,
	setCheckoutVariantForTracks,
} from '../lib/checkout-variant-tracks';
import {
	recordCheckoutVariantSignupComplete,
	recordSignupRegistration,
} from '../lib/record-checkout-variant-signup';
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
		{
			is_plan: true,
			is_domain_registration: false,
			site_id: 123,
			wpcom_product_slug: 'value_bundle-3y',
		},
		{
			is_plan: false,
			is_domain_registration: true,
			site_id: 123,
			wpcom_product_slug: 'dotcom_domain',
		},
	],
} as unknown as Receipt;

function at( path: string ) {
	window.history.replaceState( null, '', path );
}

beforeEach( () => {
	vi.clearAllMocks();
	window.sessionStorage.clear();
	setCheckoutVariantForTracks( undefined );
	at( '/' );
} );

describe( 'checkout_variant on Tracks events', () => {
	it( 'is set while checkout shows the variant, and gone after', () => {
		setCheckoutVariantForTracks( SINGLE_PAGE_SIGNUP_VARIANT );
		expect( getCheckoutVariantTracksProps() ).toEqual( { checkout_variant: 'single_page_signup' } );
		setCheckoutVariantForTracks( undefined );
		expect( getCheckoutVariantTracksProps() ).toEqual( {} );
	} );

	it( 'stays on checkout’s pages after Pay in the same tab, and nowhere else', () => {
		rememberCheckoutVariantPurchase( { variant: SINGLE_PAGE_SIGNUP_VARIANT, at: Date.now() } );
		at( '/checkout/thank-you/no-site/pending/1' );
		expect( getCheckoutVariantTracksProps() ).toEqual( { checkout_variant: 'single_page_signup' } );
		at( '/home/example.wordpress.com' );
		expect( getCheckoutVariantTracksProps() ).toEqual( {} );
	} );

	it( 'forgets a purchase over an hour old', () => {
		rememberCheckoutVariantPurchase( {
			variant: SINGLE_PAGE_SIGNUP_VARIANT,
			at: Date.now() - 2 * 60 * 60 * 1000,
		} );
		at( '/checkout/thank-you/no-site/pending/1' );
		expect( getCheckoutVariantTracksProps() ).toEqual( {} );
	} );
} );

describe( 'recordSignupRegistration', () => {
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
} );

describe( 'recordCheckoutVariantSignupComplete', () => {
	it( 'records the signup once, with the plan, domain and site', () => {
		rememberCheckoutVariantPurchase( { variant: SINGLE_PAGE_SIGNUP_VARIANT, at: Date.now() } );
		recordCheckoutVariantSignupComplete( receipt );
		recordCheckoutVariantSignupComplete( receipt );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 2 );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_signup_complete',
			expect.objectContaining( {
				flow: 'single-page-signup',
				blog_id: 123,
				is_new_user: true,
				plan_product_slug: 'value_bundle-3y',
				domain_product_slug: 'dotcom_domain',
			} )
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_new_user_site_creation', {
			flow: 'single-page-signup',
			device: 'desktop',
			framework: 'checkout',
		} );
	} );

	it( 'records nothing for a purchase that wasn’t paid in single-page signup', () => {
		recordCheckoutVariantSignupComplete( receipt );
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'records nothing for a checkout other than the signed-out plan checkout', () => {
		rememberCheckoutVariantPurchase( { variant: SINGLE_PAGE_SIGNUP_VARIANT, at: Date.now() } );
		recordCheckoutVariantSignupComplete( { ...receipt, checkout_type: undefined } );
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );
} );
