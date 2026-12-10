/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { type Mock, vi } from 'vitest';
import { makeLayout, redirectLoggedOut, render as clientRender } from 'calypso/controller';
import { giftClaim } from 'calypso/gift-claim';
import { recordSiftScienceUser } from 'calypso/lib/siftscience';
import { noSite } from 'calypso/my-sites/controller';
import {
	checkout,
	checkoutAkismetSiteless,
	checkoutMarketplaceSiteless,
	checkoutStudioSiteless,
	checkoutWpcomSiteless,
	redirectJetpackSiteCheckoutWithoutPurchaseToken,
} from '../controller';
import registerCheckoutRoutes from '../index';

const mockLocaleMiddleware = vi.fn();

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: vi.fn(),
} ) );

vi.mock( 'calypso/controller', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		makeLayout: vi.fn(),
		redirectLoggedOut: vi.fn(),
		render: vi.fn(),
		setLocaleMiddleware: () => mockLocaleMiddleware,
	} )
);

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	return {
		...actual,
		isEnabled: ( flag: string ) => flag === 'checkout/wpcom-gift' || actual.isEnabled( flag ),
	};
} );
vi.mock( 'calypso/gift-claim' );
vi.mock( 'calypso/lib/siftscience' );
vi.mock( 'calypso/my-sites/controller' );
vi.mock( 'calypso/my-sites/email/paths' );
vi.mock( '../controller' );

describe( 'checkout routes', () => {
	beforeEach( () => {
		vi.mocked( page ).mockClear();
	} );

	const registrationIndexOf = ( path: string ) =>
		( page as unknown as Mock ).mock.calls.findIndex( ( [ route ] ) => route === path );

	it( 'guards the WordPress.com siteless route with redirectLoggedOut', () => {
		registerCheckoutRoutes();

		expect( page ).toHaveBeenCalledWith(
			'/checkout/wpcom/:productSlug',
			mockLocaleMiddleware,
			redirectLoggedOut,
			noSite,
			checkoutWpcomSiteless,
			makeLayout,
			clientRender
		);
	} );

	// page.js matches in registration order, so /checkout/:product/:domainOrProduct
	// would swallow this route.
	it( 'registers the WordPress.com siteless route ahead of the generic product route', () => {
		registerCheckoutRoutes();

		const wpcomIndex = registrationIndexOf( '/checkout/wpcom/:productSlug' );
		const genericIndex = registrationIndexOf( '/checkout/:product/:domainOrProduct' );

		expect( wpcomIndex ).toBeGreaterThanOrEqual( 0 );
		expect( genericIndex ).toBeGreaterThanOrEqual( 0 );
		expect( wpcomIndex ).toBeLessThan( genericIndex );
	} );

	it( 'checks the purchase token before the Jetpack checkout for a site', () => {
		registerCheckoutRoutes();

		expect( page ).toHaveBeenCalledWith(
			'/checkout/jetpack/:siteSlug/:productSlug',
			mockLocaleMiddleware,
			redirectJetpackSiteCheckoutWithoutPurchaseToken,
			checkout,
			makeLayout,
			clientRender
		);
	} );

	it( 'guards the Studio checkout route with redirectLoggedOut', () => {
		registerCheckoutRoutes();

		expect( page ).toHaveBeenCalledWith(
			'/checkout/studio/:productSlug',
			mockLocaleMiddleware,
			redirectLoggedOut,
			noSite,
			checkoutStudioSiteless,
			makeLayout,
			clientRender
		);
	} );

	it( 'registers the Studio checkout route ahead of the generic product route', () => {
		registerCheckoutRoutes();

		const studioIndex = registrationIndexOf( '/checkout/studio/:productSlug' );
		const genericIndex = registrationIndexOf( '/checkout/:product/:domainOrProduct' );

		expect( studioIndex ).toBeGreaterThanOrEqual( 0 );
		expect( genericIndex ).toBeGreaterThanOrEqual( 0 );
		expect( studioIndex ).toBeLessThan( genericIndex );
	} );

	// Single-segment, so it competes with /checkout/:domainOrProduct rather than the two-segment
	// route above.
	it( 'registers the Studio return route ahead of the generic product route', () => {
		registerCheckoutRoutes();

		const studioReturnIndex = registrationIndexOf( '/checkout/studio-return' );
		const genericIndex = registrationIndexOf( '/checkout/:domainOrProduct' );

		expect( studioReturnIndex ).toBeGreaterThanOrEqual( 0 );
		expect( genericIndex ).toBeGreaterThanOrEqual( 0 );
		expect( studioReturnIndex ).toBeLessThan( genericIndex );
	} );

	it( 'registers the Student redirect ahead of the generic product route', () => {
		registerCheckoutRoutes();

		const studentIndex = registrationIndexOf( '/checkout/student' );
		const genericIndex = registrationIndexOf( '/checkout/:domainOrProduct' );

		expect( studentIndex ).toBeGreaterThanOrEqual( 0 );
		expect( genericIndex ).toBeGreaterThanOrEqual( 0 );
		expect( studentIndex ).toBeLessThan( genericIndex );
	} );

	it( 'registers the gift claim page without redirectLoggedOut', () => {
		registerCheckoutRoutes();

		expect( page ).toHaveBeenCalledWith(
			expect.arrayContaining( [ '/checkout/gift/claim/:blogId/:key' ] ),
			giftClaim,
			makeLayout,
			clientRender
		);
	} );

	// Otherwise `claim` is read as a product slug, or the route falls through to the
	// logged-out redirect at the end.
	it.each( [ '/checkout/gift/:productSlug', '/checkout/:domainOrProduct', '/checkout*' ] )(
		'registers the gift claim page ahead of %s',
		( path ) => {
			registerCheckoutRoutes();

			const calls = ( page as unknown as Mock ).mock.calls;
			const claimIndex = calls.findIndex(
				( [ route ] ) => Array.isArray( route ) && route.includes( '/checkout/gift/claim/*' )
			);
			const otherIndex = calls.findLastIndex( ( [ route ] ) => route === path );

			expect( claimIndex ).toBeGreaterThanOrEqual( 0 );
			expect( otherIndex ).toBeGreaterThan( claimIndex );
		}
	);

	it( 'registers the gift claim page ahead of Sift', () => {
		registerCheckoutRoutes();

		const calls = ( page as unknown as Mock ).mock.calls;
		const claimIndex = calls.findIndex(
			( [ route ] ) => Array.isArray( route ) && route.includes( '/checkout/gift/claim/*' )
		);
		const siftIndex = calls.findIndex( ( [ , handler ] ) => handler === recordSiftScienceUser );

		expect( siftIndex ).toBeGreaterThanOrEqual( 0 );
		expect( claimIndex ).toBeGreaterThanOrEqual( 0 );
		expect( claimIndex ).toBeLessThan( siftIndex );
	} );

	describe( 'siteless renewals by subscription ID', () => {
		it.each( [
			[ '/checkout/akismet/renew/:subscriptionId', checkoutAkismetSiteless ],
			[ '/checkout/marketplace/renew/:subscriptionId', checkoutMarketplaceSiteless ],
			[ '/checkout/passport/renew/:subscriptionId', checkoutMarketplaceSiteless ],
		] )( 'registers %s with its siteless handler', ( path, handler ) => {
			registerCheckoutRoutes();

			expect( page ).toHaveBeenCalledWith(
				path,
				mockLocaleMiddleware,
				redirectLoggedOut,
				noSite,
				handler,
				makeLayout,
				clientRender
			);
		} );

		// These are four-segment paths, so /checkout/:product/renew/:purchaseId would
		// swallow them and read the service name as the product slug.
		it.each( [
			'/checkout/akismet/renew/:subscriptionId',
			'/checkout/marketplace/renew/:subscriptionId',
			'/checkout/passport/renew/:subscriptionId',
		] )( 'registers %s ahead of the generic renewal route', ( path ) => {
			registerCheckoutRoutes();

			const sitelessIndex = registrationIndexOf( path );
			const genericIndex = registrationIndexOf( '/checkout/:product/renew/:purchaseId' );

			expect( sitelessIndex ).toBeGreaterThanOrEqual( 0 );
			expect( genericIndex ).toBeGreaterThanOrEqual( 0 );
			expect( sitelessIndex ).toBeLessThan( genericIndex );
		} );
	} );
} );
