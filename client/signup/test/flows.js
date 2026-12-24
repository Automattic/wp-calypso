/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { consumeDirectInstallToken } from 'calypso/my-sites/marketplace/pages/marketplace-product-install/direct-install-token';
import flows from 'calypso/signup/config/flows';
import mockedFlows from './fixtures/flows';

describe( 'Signup Flows Configuration', () => {
	describe( 'getFlow', () => {
		beforeAll( () => {
			vi.spyOn( flows, 'getFlows' ).mockReturnValue( mockedFlows );
		} );

		test( 'should return the full flow when the user is not logged in', () => {
			expect( flows.getFlow( 'main', false ).steps ).toEqual( [ 'user', 'domains' ] );
		} );

		test( 'should remove the user step from the flow when the user is logged in', () => {
			expect( flows.getFlow( 'main', true ).steps ).toEqual( [ 'domains' ] );
		} );
	} );

	describe( 'excludeSteps', () => {
		beforeAll( () => {
			vi.spyOn( flows, 'getFlows' ).mockReturnValue( mockedFlows );
		} );

		afterAll( () => {
			flows.excludeStep();
		} );

		test( 'should exclude domains step from getFlow', () => {
			flows.excludeStep( 'domains' );
			expect( flows.getFlow( 'main', false ).steps ).toEqual( [ 'user' ] );
		} );
	} );

	describe( 'site-selected destination', () => {
		beforeAll( () => {
			vi.restoreAllMocks();
		} );

		const getDestination = ( dependencies, localeSlug ) =>
			flows
				.getFlows()
				[ 'site-selected' ].destination(
					{ flowName: 'site-selected', ...dependencies },
					localeSlug
				);

		test.each( [
			'personal-bundle',
			'personal-bundle-monthly',
			'value_bundle',
			'value_bundle-2y',
			'business-bundle',
			'business-bundle-monthly',
		] )( 'hands a %s purchase over to the onboarding post-checkout step', ( product_slug ) => {
			expect( getDestination( { siteSlug: 'example.com', cartItems: [ { product_slug } ] } ) ).toBe(
				'/setup/onboarding/post-checkout-onboarding?siteSlug=example.com&ref=site-selected'
			);
		} );

		test.each( [
			[ 'the free plan', [ { product_slug: 'free_plan' } ] ],
			[ 'a plan without Big Sky', [ { product_slug: 'ecommerce-bundle' } ] ],
			[ 'an empty cart', [] ],
			[ 'no cart', null ],
		] )( 'lands on My Home with %s', ( _label, cartItems ) => {
			expect( getDestination( { siteSlug: 'example.com', cartItems } ) ).toBe(
				'/home/example.com?ref=site-selected'
			);
		} );

		test( 'keeps the locale on the post-checkout step', () => {
			expect(
				getDestination(
					{ siteSlug: 'example.com', cartItems: [ { product_slug: 'personal-bundle' } ] },
					'fr'
				)
			).toBe(
				'/setup/onboarding/post-checkout-onboarding/fr?siteSlug=example.com&ref=site-selected'
			);
		} );

		test( 'lands on redirect_to instead of the chooser when one is given', () => {
			expect(
				getDestination( {
					siteSlug: 'example.com',
					redirect_to: '/sites/example.com',
					cartItems: [ { product_slug: 'personal-bundle' } ],
				} )
			).toBe( '/sites/example.com' );
		} );

		test.each( [
			[ 'the new site', 'https://example.com/wp-admin/' ],
			[ 'WordPress.com', 'https://wordpress.com/home/example.com' ],
			[ 'a WordPress.com subdomain', 'https://example.wordpress.com/wp-admin/' ],
		] )( 'follows a redirect_to on %s', ( _label, redirect_to ) => {
			expect(
				getDestination( {
					siteSlug: 'example.com',
					redirect_to,
					cartItems: [ { product_slug: 'personal-bundle' } ],
				} )
			).toBe( redirect_to );
		} );

		test.each( [
			'javascript:alert(document.domain)',
			'data:text/html,<script>alert(1)</script>',
			'https://evil.example/',
			'//evil.example/',
			'/\\evil.example/',
		] )( 'ignores the unsafe redirect_to %s', ( redirect_to ) => {
			expect(
				getDestination( {
					siteSlug: 'example.com',
					redirect_to,
					cartItems: [ { product_slug: 'personal-bundle' } ],
				} )
			).toBe( '/setup/onboarding/post-checkout-onboarding?siteSlug=example.com&ref=site-selected' );
		} );
	} );

	describe( 'free destination', () => {
		const getDestination = ( dependencies ) =>
			flows
				.getFlows()
				.free.destination( { flowName: 'free', siteSlug: 'example.com', ...dependencies } );

		test( 'ignores a javascript: redirect_to', () => {
			expect( getDestination( { redirect_to: 'javascript:alert(document.domain)' } ) ).toBe(
				getDestination( {} )
			);
		} );
	} );

	describe( 'account destination', () => {
		const getDestination = ( dependencies ) => flows.getFlows().account.destination( dependencies );

		test.each( [
			[ 'a custom domain in redirect', { redirect: 'https://example.com/post/' }, '/' ],
			[
				'a custom domain in sanitizedRedirect',
				{ sanitizedRedirect: 'https://example.com/post/' },
				'https://example.com/post/',
			],
			[ 'a javascript: redirect', { redirect: 'javascript:alert(document.domain)' }, '/' ],
			[
				'a javascript: oauth2_redirect on the public API host',
				{ oauth2_redirect: 'javascript://public-api.wordpress.com/%0Aalert(document.domain)' },
				'/',
			],
		] )( 'with %s', ( _label, dependencies, expected ) => {
			expect( getDestination( dependencies ) ).toBe( expected );
		} );
	} );

	describe( 'with-plugin destination', () => {
		beforeAll( () => {
			vi.restoreAllMocks();
		} );
		beforeEach( () => {
			window.sessionStorage.clear();
		} );

		const getDestination = ( dependencies ) =>
			flows.getFlows()[ 'with-plugin' ].destination( dependencies );

		test( 'sends a free plugin to its installation page with a stored direct-install token', () => {
			const destination = new URL(
				getDestination( { siteSlug: 'example.com', pluginParameter: 'mailpoet' } ),
				'https://wordpress.com'
			);

			expect( destination.pathname ).toBe( '/marketplace/plugin/mailpoet/install/example.com' );
			const token = destination.searchParams.get( 'directInstall' );
			expect( token ).not.toBe( '1' );
			expect( consumeDirectInstallToken( token ) ).toBe( true );
		} );

		test( 'sends a plugin with a billing period to the thank-you page', () => {
			expect(
				getDestination( {
					siteSlug: 'example.com',
					pluginParameter: 'sensei-pro',
					pluginBillingPeriod: 'ANNUALLY',
				} )
			).toBe( '/marketplace/thank-you/example.com?plugins=sensei-pro' );
		} );
	} );

	describe( 'filterDestination with checkout URLs', () => {
		// Mock the required modules
		beforeAll( () => {
			// Mock getQueryArgs to return empty object
			vi.doMock( 'calypso/lib/query-args', () => ( {
				getQueryArgs: () => ( {} ),
			} ) );

			// Mock pathToUrl to return the path as-is
			vi.doMock( 'calypso/lib/url', async () => ( {
				addQueryArgs: ( await vi.importActual( 'calypso/lib/url' ) ).addQueryArgs,
				pathToUrl: ( path ) => `https://wordpress.com${ path }`,
			} ) );
		} );

		test( 'should not add celebrateLaunch=true to the checkout back URL', () => {
			const { filterDestination } = flows;

			const dependencies = {
				siteSlug: 'test-site',
				cartItem: 'premium_plan',
			};
			const destination = '/home/test-site';
			const flowName = 'onboarding';
			const localeSlug = 'en';

			const result = filterDestination( destination, dependencies, flowName, localeSlug );

			expect( result ).toContain( '/checkout/test-site' );
			expect( result ).toContain( 'checkoutBackUrl=' );
			expect( result ).not.toContain( 'celebrateLaunch%3Dtrue' );
		} );

		test( 'should return to the plans grid with the plugin params for the with-plugin flow', () => {
			// getQueryArgs is mocked to return {} above, so this also guards that the params come
			// from the dependency store rather than the (empty) current URL query.
			const { filterDestination } = flows;

			const dependencies = {
				siteSlug: 'test-site',
				cartItem: 'business_plan',
				pluginParameter: 'sensei-pro',
				pluginBillingPeriod: 'ANNUALLY',
			};
			const destination = '/marketplace/thank-you/test-site?plugins=sensei-pro';

			const result = filterDestination( destination, dependencies, 'with-plugin', 'en' );

			expect( result ).toContain( 'plans-with-plugin' );
			expect( result ).toContain( 'plugin%3Dsensei-pro' );
			expect( result ).toContain( 'billing_period%3DANNUALLY' );
			expect( result ).toContain( 'intervalType%3Dyearly' );
		} );

		test( 'should return to My Home instead of the post-checkout step for the site-selected flow', () => {
			const { filterDestination } = flows;

			const dependencies = {
				siteSlug: 'test-site',
				cartItems: [ { product_slug: 'personal-bundle' } ],
			};
			const destination =
				'/setup/onboarding/post-checkout-onboarding?siteSlug=test-site&ref=site-selected';

			const result = filterDestination( destination, dependencies, 'site-selected', 'en' );
			const { checkoutBackUrl, redirect_to } = Object.fromEntries(
				new URL( result, 'https://wordpress.com' ).searchParams
			);

			const backUrl = new URL( checkoutBackUrl );

			expect( backUrl.pathname + backUrl.search ).toBe(
				'/home/test-site?ref=site-selected&skippedCheckout=1'
			);
			expect( redirect_to ).toBe( destination );
		} );

		test( 'should still include an empty billing_period for a free plugin', () => {
			// A free plugin has no billing period, but billing_period is a required query dependency,
			// so the back URL must still carry it (empty) or the flow controller rejects the URL.
			const { filterDestination } = flows;

			const dependencies = {
				siteSlug: 'test-site',
				cartItem: 'personal_plan',
				pluginParameter: 'mailpoet',
			};
			const destination = '/marketplace/plugin/mailpoet/install/test-site';

			const result = filterDestination( destination, dependencies, 'with-plugin', 'en' );

			expect( result ).toContain( 'plans-with-plugin' );
			expect( result ).toContain( 'plugin%3Dmailpoet' );
			expect( result ).toContain( 'billing_period%3D' );
			expect( result ).not.toContain( 'intervalType' );
		} );
	} );
} );
