/**
 * @vitest-environment jsdom
 */
import { siteByIdQuery } from '@automattic/api-queries';
import { disable, enable } from '@automattic/calypso-config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useSelector } from 'calypso/state';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import { getSiteId } from 'calypso/state/sites/selectors';
import { createTestSite } from '../src/test/util';
import useValidCheckoutBackUrl from '../use-valid-checkout-back-url';
import type { Site } from '@automattic/api-core';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';
import type { ReactNode } from 'react';

vi.mock( 'calypso/state', () => ( {
	useSelector: vi.fn(),
} ) );
vi.mock( 'calypso/state/selectors/get-initial-query-arguments' );
vi.mock( 'calypso/state/sites/selectors' );

const siteSlug = 'example-site.com';
const siteId = 654;

function renderWithSite( site: Partial< Site > ) {
	const queryClient = new QueryClient();
	const { queryKey } = siteByIdQuery( siteId );
	queryClient.setQueryDefaults( queryKey, { staleTime: Infinity } );
	queryClient.setQueryData( queryKey, createTestSite( { ID: siteId, slug: siteSlug, ...site } ) );
	const wrapper = ( { children }: { children: ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
	);
	return renderHook(
		() => useValidCheckoutBackUrl( siteSlug, { sitelessCheckoutType: undefined } ),
		{ wrapper }
	);
}

describe( 'useValidCheckoutBackUrl', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		( useSelector as Mock ).mockImplementation( ( selector ) => selector( {} ) );
		( getInitialQueryArguments as Mock ).mockReturnValue( { checkoutBackUrl: undefined } );
		( getSiteId as Mock ).mockReturnValue( siteId );
	} );

	it( 'returns a jetpack pricing back url for jetpack sites', () => {
		const { result } = renderWithSite( { jetpack: true } );

		expect( result.current ).toBe( `https://cloud.jetpack.com/pricing/${ siteSlug }` );
	} );

	it( 'returns no back url for atomic sites', () => {
		const { result } = renderWithSite( { jetpack: true, is_wpcom_atomic: true } );

		expect( result.current ).toBeUndefined();
	} );

	it( 'returns the Akismet pricing page for the Akismet siteless checkout', () => {
		( getSiteId as Mock ).mockReturnValue( null );
		const wrapper = ( { children }: { children: ReactNode } ) => (
			<QueryClientProvider client={ new QueryClient() }>{ children }</QueryClientProvider>
		);
		const { result } = renderHook(
			() => useValidCheckoutBackUrl( undefined, { sitelessCheckoutType: 'akismet' } ),
			{ wrapper }
		);

		expect( result.current ).toBe( 'https://akismet.com/pricing' );
	} );
} );

function renderSiteless( sitelessCheckoutType: SitelessCheckoutType = 'studio' ) {
	const queryClient = new QueryClient();
	const wrapper = ( { children }: { children: ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
	);
	return renderHook( () => useValidCheckoutBackUrl( undefined, { sitelessCheckoutType } ), {
		wrapper,
	} );
}

describe( 'useValidCheckoutBackUrl on the Studio checkout', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		( useSelector as Mock ).mockImplementation( ( selector ) => selector( {} ) );
		( getInitialQueryArguments as Mock ).mockReturnValue( {} );
		( getSiteId as Mock ).mockReturnValue( null );
	} );

	afterEach( () => {
		window.history.pushState( {}, '', '/' );
	} );

	it( 'defaults to the Studio website', () => {
		window.history.pushState( {}, '', '/checkout/studio/studio-cloud-monthly' );

		expect( renderSiteless().result.current ).toBe( 'https://wordpress.studio/' );
	} );

	// leaveCheckout takes a back URL over cancel_to, so a default here would swallow the
	// desktop app's own cancel target.
	it.each( [ '?cancel_to=%2Fcheckout%2Fstudio-return%3FstudioSiteId%3Dabc', '?studioSiteId=abc' ] )(
		'leaves the desktop round trip its own cancel target (%s)',
		( search ) => {
			window.history.pushState( {}, '', `/checkout/studio/studio-cloud-monthly${ search }` );

			expect( renderSiteless().result.current ).toBeUndefined();
		}
	);

	it( 'leaves an allowed cancel_to to leaveCheckout', () => {
		window.history.pushState(
			{},
			'',
			'/checkout/studio/studio-cloud-monthly?cancel_to=https%3A%2F%2Fapp.wordpress.studio%2F'
		);

		expect( renderSiteless().result.current ).toBeUndefined();
	} );

	// leaveCheckout ignores a cancel_to on another host, which would leave a Studio buyer on
	// WordPress.com's plans page.
	it( 'keeps the default when cancel_to is on a host checkout does not allow', () => {
		window.history.pushState(
			{},
			'',
			'/checkout/studio/studio-cloud-monthly?cancel_to=https%3A%2F%2Fwordpress.studio.example.com%2F'
		);

		expect( renderSiteless().result.current ).toBe( 'https://wordpress.studio/' );
	} );

	it( 'keeps the default when studioSiteId is not one the round trip accepts', () => {
		window.history.pushState( {}, '', '/checkout/studio/studio-cloud-monthly?studioSiteId=' );

		expect( renderSiteless().result.current ).toBe( 'https://wordpress.studio/' );
	} );

	it( 'gives the WordPress.com siteless checkout no default', () => {
		window.history.pushState( {}, '', '/checkout/wpcom/studio-cloud-monthly' );

		expect( renderSiteless( 'wpcom' ).result.current ).toBeUndefined();
	} );

	it( 'accepts a checkoutBackUrl on a Studio host', () => {
		window.history.pushState( {}, '', '/checkout/studio/studio-cloud-monthly' );
		( getInitialQueryArguments as Mock ).mockReturnValue( {
			checkoutBackUrl: 'https://wordpress.studio/pricing',
		} );

		expect( renderSiteless().result.current ).toBe( 'https://wordpress.studio/pricing' );
	} );

	it( 'accepts a checkoutBackUrl on the certification site', () => {
		window.history.pushState( {}, '', '/checkout/wpcom/studio-cloud-monthly' );
		( getInitialQueryArguments as Mock ).mockReturnValue( {
			checkoutBackUrl: 'https://wordpresscertifications.com/exam/',
		} );

		expect( renderSiteless( 'wpcom' ).result.current ).toBe(
			'https://wordpresscertifications.com/exam/'
		);
	} );
} );

describe( 'useValidCheckoutBackUrl on domain signup', () => {
	const getBackUrl = ( query: Record< string, string > ) => {
		( getInitialQueryArguments as Mock ).mockReturnValue( query );
		return renderSiteless( 'domainonly' ).result.current;
	};

	beforeEach( () => {
		vi.clearAllMocks();
		( useSelector as Mock ).mockImplementation( ( selector ) => selector( {} ) );
		( getSiteId as Mock ).mockReturnValue( null );
		enable( 'checkout/single-page-signup-domains' );
	} );

	afterEach( () => disable( 'checkout/single-page-signup-domains' ) );

	it( 'goes to the domain search when the address has no way back', () => {
		expect( getBackUrl( { checkout_redesign: 'signup' } ) ).toBe(
			`${ window.location.origin }/start/domain/domain-only`
		);
	} );

	it( 'keeps the search the buyer came from', () => {
		const checkoutBackUrl = `${ window.location.origin }/start/domain/domain-only?new=example`;
		expect( getBackUrl( { checkout_redesign: 'signup', checkoutBackUrl } ) ).toBe(
			checkoutBackUrl
		);
	} );

	it( 'ignores a way back to another site', () => {
		expect(
			getBackUrl( { checkout_redesign: 'signup', checkoutBackUrl: 'https://evil.example/start' } )
		).toBeUndefined();
	} );

	it( 'changes nothing for other domain-only checkouts, or with the flag off', () => {
		const checkoutBackUrl = `${ window.location.origin }/start/domain/domain-only`;
		expect( getBackUrl( {} ) ).toBeUndefined();
		expect( getBackUrl( { checkoutBackUrl } ) ).toBeUndefined();
		disable( 'checkout/single-page-signup-domains' );
		expect( getBackUrl( { checkout_redesign: 'signup' } ) ).toBeUndefined();
		expect( getBackUrl( { checkout_redesign: 'signup', checkoutBackUrl } ) ).toBeUndefined();
	} );
} );
