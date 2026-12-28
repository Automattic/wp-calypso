/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import { getBackUrl, leaveCheckout } from '../calypso-checkout-leave';

vi.mock( 'calypso/lib/navigate', () => ( {
	navigate: vi.fn(),
} ) );

describe( 'leaveCheckout', () => {
	beforeEach( () => {
		// Reset all mocks before each test
		vi.clearAllMocks();
		window.history.replaceState( null, '', '/checkout' );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
		vi.spyOn( window.history, 'back' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	describe( 'cancel_to parameter handling', () => {
		it( 'should redirect to cancel_to path when it is a relative URL', () => {
			window.history.replaceState( null, '', '/checkout?cancel_to=/home' );

			leaveCheckout( {} );

			expect( browserLocation.assign ).toHaveBeenCalledWith( `${ window.location.origin }/home` );
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'should not navigate to cancel_to path when it is an absolute URL', () => {
			window.history.replaceState( null, '', '/checkout?cancel_to=https://evil.com' );

			leaveCheckout( {} );

			expect( browserLocation.assign ).not.toHaveBeenCalled();
			expect( navigate ).toHaveBeenCalledWith( '/start' );
		} );

		it( 'should not navigate to cancel_to path when it is a protocol-relative URL', () => {
			window.history.replaceState( null, '', '/checkout?cancel_to=//evil.com' );

			leaveCheckout( {} );

			expect( browserLocation.assign ).not.toHaveBeenCalled();
			expect( navigate ).toHaveBeenCalledWith( '/start' );
		} );

		it( 'should not navigate to cancel_to path when it is trying to bypass relative path check', () => {
			window.history.replaceState( null, '', '/checkout?cancel_to=/\\evil.com' );

			leaveCheckout( {} );

			expect( browserLocation.assign ).not.toHaveBeenCalled();
			expect( navigate ).toHaveBeenCalledWith( '/start' );
		} );

		it( 'should keep the query string when redirecting to the Studio return page', () => {
			const studioSiteId = 'b419d647-95e0-4b32-95fc-6ee255aa465d';
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent(
					`/checkout/studio-return?studioSiteId=${ studioSiteId }&studioReturnTo=publish-site`
				) }`
			);

			leaveCheckout( {} );

			expect( browserLocation.assign ).toHaveBeenCalledWith(
				`${ window.location.origin }/checkout/studio-return?studioSiteId=${ studioSiteId }&studioReturnTo=publish-site`
			);
		} );

		it.each( [
			'https://cloud.jetpack.com/purchases/subscriptions/example.com/123',
			// Its dev server needn't share checkout's port: `start-jetpack-cloud-p` runs on 3001.
			'http://jetpack.cloud.localhost:3001/purchases/subscriptions/example.com/123',
		] )( 'should redirect to cancel_to when it is a Jetpack Cloud URL: %s', ( cancelTo ) => {
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
			);

			leaveCheckout( {} );

			expect( browserLocation.assign ).toHaveBeenCalledWith( cancelTo );
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'should not redirect to cancel_to on a host that only starts with Jetpack Cloud', () => {
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent(
					'https://cloud.jetpack.com.evil.com/purchases'
				) }`
			);

			leaveCheckout( {
				siteSlug: 'test.wordpress.com',
				userHasClearedCart: true,
			} );

			expect( navigate ).toHaveBeenCalledWith( '/plans/test.wordpress.com' );
		} );

		it.each( [ 'https://wordpress.studio/pricing', 'https://app.wordpress.studio/' ] )(
			'should redirect to cancel_to when it is a Studio URL: %s',
			( cancelTo ) => {
				window.history.replaceState(
					null,
					'',
					`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
				);

				leaveCheckout( {} );

				expect( browserLocation.assign ).toHaveBeenCalledWith( cancelTo );
				expect( navigate ).not.toHaveBeenCalled();
			}
		);

		it( 'should not redirect to cancel_to on a host that only starts with a Studio host', () => {
			const cancelTo = 'https://wordpress.studio.example.com/pricing';
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
			);

			leaveCheckout( { siteSlug: 'test.wordpress.com' } );

			expect( browserLocation.assign ).not.toHaveBeenCalledWith( cancelTo );
			expect( navigate ).toHaveBeenCalledWith( '/plans/test.wordpress.com' );
		} );

		it( 'should redirect to cancel_to when it is on the certification site', () => {
			const cancelTo = 'https://wordpresscertifications.com/exam/?status=cancelled&step=1';
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
			);

			leaveCheckout( {} );

			expect( browserLocation.assign ).toHaveBeenCalledWith( cancelTo );
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'should not redirect to cancel_to on a host that only starts with the certification site', () => {
			const cancelTo = 'https://wordpresscertifications.com.example.com/';
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
			);

			leaveCheckout( {} );

			expect( browserLocation.assign ).not.toHaveBeenCalled();
			expect( navigate ).toHaveBeenCalledWith( '/start' );
		} );

		it.each( [
			'https://my.wordpress.com@evil.example.com/',
			'https://my.wordpress.com.evil.example.com/',
		] )( 'should not redirect to cancel_to %s', ( cancelTo ) => {
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
			);

			leaveCheckout( {
				siteSlug: 'test.wordpress.com',
				userHasClearedCart: true,
			} );

			expect( browserLocation.assign ).not.toHaveBeenCalledWith( cancelTo );
			expect( navigate ).toHaveBeenCalledWith( '/plans/test.wordpress.com' );
		} );

		it( 'should redirect to cancel_to when it is a dashboard URL', () => {
			const cancelTo = 'https://my.wordpress.com/sites/example.com';
			window.history.replaceState(
				null,
				'',
				`/checkout?cancel_to=${ encodeURIComponent( cancelTo ) }`
			);

			leaveCheckout( {} );

			expect( browserLocation.assign ).toHaveBeenCalledWith( cancelTo );
		} );

		it( 'should fall through to closeUrl when cancel_to is an invalid external URL', () => {
			window.history.replaceState( null, '', '/checkout?cancel_to=https://evil.com/malicious' );

			leaveCheckout( {
				siteSlug: 'test.wordpress.com',
				userHasClearedCart: true,
			} );

			expect( browserLocation.assign ).not.toHaveBeenCalledWith( 'https://evil.com/malicious' );
			expect( navigate ).toHaveBeenCalledWith( '/plans/test.wordpress.com' );
		} );
	} );

	describe( 'leaving a site move', () => {
		it.each( [
			[ 'cancel_to', {} ],
			[
				'the back URL',
				{ forceCheckoutBackUrl: 'https://example.com/setup/site-migration/plans' },
			],
		] )( 'takes checkout’s place in history when going to %s', ( _, args ) => {
			const search = '?flow=site-migration&cancel_to=/setup/site-migration/plans';
			window.history.replaceState( null, '', `/checkout/example.com${ search }` );

			leaveCheckout( args );

			// So the step's own Back doesn't return to checkout.
			expect( browserLocation.replace ).toHaveBeenCalledWith(
				'https://example.com/setup/site-migration/plans'
			);
			expect( browserLocation.assign ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'history_back parameter handling', () => {
		it( 'should use history back to return to previous page when the flag is present', () => {
			window.history.replaceState( null, '', '/checkout?history_back=1' );
			leaveCheckout( {} );
			expect( window.history.back ).toHaveBeenCalled();
		} );
	} );

	describe( 'forgetting a logged-out signup cart', () => {
		beforeEach( () => {
			window.localStorage.setItem( 'shoppingCart', '{}' );
			window.localStorage.setItem( 'siteParams', '{}' );
		} );

		afterEach( () => {
			window.localStorage.clear();
		} );

		it( "clears signup's cart and reloads the close URL", () => {
			leaveCheckout( { createUserAndSiteBeforeTransaction: true, userHasClearedCart: true } );
			expect( window.localStorage.getItem( 'shoppingCart' ) ).toBeNull();
			expect( window.localStorage.getItem( 'siteParams' ) ).toBeNull();
			expect( browserLocation.assign ).toHaveBeenCalledWith( '/start' );
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'still honours cancel_to', () => {
			window.history.replaceState( null, '', '/checkout?cancel_to=/home' );
			leaveCheckout( { createUserAndSiteBeforeTransaction: true, userHasClearedCart: true } );
			expect( window.localStorage.getItem( 'shoppingCart' ) ).toBeNull();
			expect( browserLocation.assign ).toHaveBeenCalledWith( `${ window.location.origin }/home` );
		} );

		it( 'still honours history_back', () => {
			window.history.replaceState( null, '', '/checkout?history_back=1' );
			leaveCheckout( { createUserAndSiteBeforeTransaction: true, userHasClearedCart: true } );
			expect( window.localStorage.getItem( 'siteParams' ) ).toBeNull();
			expect( window.history.back ).toHaveBeenCalled();
		} );
	} );

	describe( 'leaving single-page signup', () => {
		const signupLeaveUrl = 'https://wordpress.com/fr/pricing/';

		afterEach( () => {
			window.localStorage.clear();
		} );

		it( 'goes to the pricing page, not to onboarding or cancel_to', () => {
			window.history.replaceState( null, '', '/checkout/unified/personal?cancel_to=/start' );
			leaveCheckout( { signupLeaveUrl } );
			expect( browserLocation.assign ).toHaveBeenCalledWith( signupLeaveUrl );
			expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'forgets the emptied logged-out cart on the way', () => {
			window.localStorage.setItem( 'shoppingCart', '{}' );
			leaveCheckout( {
				signupLeaveUrl,
				createUserAndSiteBeforeTransaction: true,
				userHasClearedCart: true,
			} );
			expect( window.localStorage.getItem( 'shoppingCart' ) ).toBeNull();
			expect( browserLocation.assign ).toHaveBeenCalledWith( signupLeaveUrl );
		} );
	} );

	describe( 'leaving a tab another tab opened', () => {
		const postMessage = vi.fn();

		beforeEach( () => {
			window.opener = { postMessage };
		} );

		afterEach( () => {
			window.opener = null;
		} );

		it( 'tells the opener and still leaves checkout', () => {
			const siteSlug = 'mywpsite.wordpress.com';

			leaveCheckout( { siteSlug, userHasClearedCart: true } );

			// Live Preview closes the tab on this message; other openers ignore it.
			expect( postMessage ).toHaveBeenCalledWith(
				{ action: 'checkoutCancelled' },
				`https://${ siteSlug }`
			);
			expect( navigate ).toHaveBeenCalledWith( `/plans/${ siteSlug }` );
		} );
	} );

	describe( 'getCloseURL handling', () => {
		it( 'returns to plans page when previous path is empty', () => {
			const siteSlug = 'mywpsite.wordpress.com';

			leaveCheckout( {
				siteSlug: siteSlug,
				userHasClearedCart: true,
			} );

			expect( navigate ).toHaveBeenCalledWith( `/plans/${ siteSlug }` );
		} );

		it( 'returns to /start if missing site slug', () => {
			leaveCheckout( {
				userHasClearedCart: true,
			} );

			expect( navigate ).toHaveBeenCalledWith( '/start' );
		} );

		it( 'returns to domain page when previous page is email upsell and cart is emptied', () => {
			const siteSlug = 'mywpsite.wordpress.com';

			leaveCheckout( {
				siteSlug: siteSlug,
				previousPath: '/domains/add/my-search-domain/email/mywpsite.wordpress.com?',
				userHasClearedCart: true,
			} );

			expect( navigate ).toHaveBeenCalledWith( `/domains/add/${ siteSlug }` );
		} );

		it( 'returns to previousPath', () => {
			const previousPath = '/previous-path';

			leaveCheckout( {
				previousPath: previousPath,
				userHasClearedCart: false,
			} );

			expect( navigate ).toHaveBeenCalledWith( previousPath );
		} );

		it( 'returns to previousPath if email upsell and cart is not emptied', () => {
			const siteSlug = 'mywpsite.wordpress.com';
			const domain = 'my-search-domain';
			const previousPath = `/domains/add/${ domain }/email/${ siteSlug }?`;

			leaveCheckout( {
				siteSlug: siteSlug,
				previousPath: previousPath,
				userHasClearedCart: false,
			} );

			expect( navigate ).toHaveBeenCalledWith( previousPath );
		} );
	} );
} );

describe( 'getBackUrl', () => {
	const urls = {
		checkoutBackUrl: 'https://example.wordpress.com/setup/onboarding/plans',
		checkoutBackUrlDomains: 'https://example.wordpress.com/setup/onboarding/domains',
		giftBackUrl: 'https://giftedsite.wordpress.com/',
	};

	it( 'goes to the step the buyer picked', () => {
		expect( getBackUrl( { ...urls, step: 'domains', hasClearedCart: false } ) ).toBe(
			urls.checkoutBackUrlDomains
		);
		expect( getBackUrl( { ...urls, step: 'plans', hasClearedCart: true } ) ).toBe(
			urls.checkoutBackUrl
		);
	} );

	it( 'falls back to closing when the flow gave no URL for the step', () => {
		expect(
			getBackUrl( {
				...urls,
				checkoutBackUrlDomains: undefined,
				step: 'domains',
				hasClearedCart: false,
			} )
		).toBe( urls.checkoutBackUrl );
	} );

	it( 'goes to the domains step after the buyer empties the cart', () => {
		expect( getBackUrl( { ...urls, hasClearedCart: true } ) ).toBe( urls.checkoutBackUrlDomains );
	} );

	it( 'goes to the back URL after emptying the cart when there is no domains URL', () => {
		expect(
			getBackUrl( { ...urls, checkoutBackUrlDomains: undefined, hasClearedCart: true } )
		).toBe( urls.checkoutBackUrl );
	} );

	it( 'prefers the back URL to the gifted site', () => {
		expect( getBackUrl( { ...urls, hasClearedCart: false } ) ).toBe( urls.checkoutBackUrl );
	} );

	it( 'goes to the gifted site when the flow gave no back URL', () => {
		expect(
			getBackUrl( {
				giftBackUrl: urls.giftBackUrl,
				checkoutBackUrl: undefined,
				checkoutBackUrlDomains: undefined,
				hasClearedCart: true,
			} )
		).toBe( urls.giftBackUrl );
	} );

	it( 'returns nothing when there is nowhere to go back to', () => {
		expect(
			getBackUrl( {
				checkoutBackUrl: undefined,
				checkoutBackUrlDomains: undefined,
				giftBackUrl: undefined,
				hasClearedCart: false,
			} )
		).toBeUndefined();
	} );
} );
