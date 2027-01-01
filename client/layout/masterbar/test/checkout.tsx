/**
 * @vitest-environment jsdom
 */
import { queryClient as checkoutQueryClient } from '@automattic/api-queries';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { useCheckoutHelpCenter } from 'calypso/my-sites/checkout/src/hooks/use-checkout-help-center';
import { resolvedRenewalDataStore } from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import CheckoutMasterbar from '../checkout';
import type { PropsWithChildren } from 'react';

vi.mock( 'calypso/my-sites/checkout/calypso-shopping-cart-provider', () => ( {
	__esModule: true,
	default: ( { children }: PropsWithChildren ) => children,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/components/leave-checkout-modal', () => ( {
	LeaveCheckoutModal: () => null,
	useCheckoutLeaveModal: () => ( { clickClose: vi.fn(), isLeaveDisabled: false } ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-help-center', () => ( {
	useCheckoutHelpCenter: vi.fn( () => ( { toggleHelpCenter: vi.fn() } ) ),
} ) );
const hostProvider = vi.hoisted( () => ( { client: null as QueryClient | null } ) );
vi.mock( 'calypso/my-sites/checkout/calypso-checkout-host-provider', () => ( {
	__esModule: true,
	default: function MockHostProvider( { children }: PropsWithChildren ) {
		hostProvider.client = useQueryClient();
		return children;
	},
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../masterbar', () => ( {
	__esModule: true,
	default: ( { children }: PropsWithChildren ) => <header>{ children }</header>,
} ) );

function renderAt( url: string, { sectionName = 'checkout', isJetpackNotAtomic = false } = {} ) {
	window.history.pushState( {}, '', url );
	return renderWithProvider(
		<CheckoutMasterbar
			title="Checkout"
			isLeavingAllowed
			isJetpackNotAtomic={ isJetpackNotAtomic }
		/>,
		{
			initialState: { ui: { section: { name: sectionName } } },
			reducers: { ui: uiReducer },
		}
	);
}

describe( 'CheckoutMasterbar', () => {
	beforeEach( () => {
		resolvedRenewalDataStore.reset();
	} );

	it( "reads checkout data through checkout's query client, so the site is fetched once", () => {
		hostProvider.client = null;
		renderAt( '/checkout/example.com' );

		expect( hostProvider.client ).toBe( checkoutQueryClient );
	} );

	it( 'tells the Help Center when it is on checkout itself', () => {
		renderAt( '/checkout/example.com' );

		expect( useCheckoutHelpCenter ).toHaveBeenLastCalledWith( { isCheckout: true } );
	} );

	it( 'tells the Help Center when it stays up on the pending page', () => {
		renderAt( '/checkout/thank-you/example.com/pending/123', {
			sectionName: 'checkout-pending',
		} );

		expect( useCheckoutHelpCenter ).toHaveBeenLastCalledWith( { isCheckout: false } );
	} );

	it( 'links Back to the agency dashboard page the cart came from', () => {
		const cancelTo = 'https://agencies-beta.automattic.com/products?category=jetpack';
		renderAt( `/checkout/agency/purchase?cancel_to=${ encodeURIComponent( cancelTo ) }` );

		expect( screen.getByRole( 'link', { name: 'Back' } ) ).toHaveAttribute( 'href', cancelTo );
	} );

	it( 'shows no Back link when the page to return to is on another host', () => {
		const cancelTo = 'https://example.com/products';
		renderAt( `/checkout/agency/purchase?cancel_to=${ encodeURIComponent( cancelTo ) }` );

		expect( screen.queryByRole( 'link', { name: 'Back' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Back' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows no Back link on the client referral checkout', () => {
		const cancelTo = 'https://agencies-beta.automattic.com/products';
		renderAt( `/checkout/agency/referral?cancel_to=${ encodeURIComponent( cancelTo ) }` );

		expect( screen.queryByRole( 'link', { name: 'Back' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Back' } ) ).not.toBeInTheDocument();
	} );

	it( 'keeps the leave prompt on the regular checkout', () => {
		renderAt( '/checkout/example.com' );

		expect( screen.getByRole( 'button', { name: 'Back' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'Back' } ) ).not.toBeInTheDocument();
	} );

	it( 'offers the leave prompt on the Studio checkout', () => {
		renderAt( '/checkout/studio/studio-cloud-monthly' );

		expect( screen.getByRole( 'button', { name: 'Back' } ) ).toBeVisible();
	} );

	it.each( [
		[ '/checkout/akismet/ak_plus_yearly_2', '.akismet-logo' ],
		[ '/checkout/jetpack/jetpack_backup_t1_yearly', '.jetpack-logo' ],
		[ '/checkout/passport/passport_yearly', '.passport-logo' ],
		[ '/checkout/studio/studio-cloud-monthly', '.masterbar__studio-logo' ],
	] )( 'shows the brand logo instead of the WordPress logo at %s', ( url, logoSelector ) => {
		const { container } = renderAt( url );

		expect( container.querySelector( logoSelector ) ).toBeVisible();
		expect(
			container.querySelector( '.step-container-v2__top-bar-wordpress-logo-wrapper' )
		).not.toBeInTheDocument();
	} );

	it( 'shows the Akismet logo even when the last selected site is a Jetpack site', () => {
		const { container } = renderAt( '/checkout/akismet/ak_plus_yearly_2', {
			isJetpackNotAtomic: true,
		} );

		expect( container.querySelector( '.akismet-logo' ) ).toBeVisible();
		expect( container.querySelector( '.jetpack-logo' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the WordPress logo on the regular checkout', () => {
		const { container } = renderAt( '/checkout/example.com' );

		expect(
			container.querySelector( '.step-container-v2__top-bar-wordpress-logo-wrapper' )
		).toBeVisible();
	} );

	describe( 'on a renewal by subscription ID', () => {
		const wordPressLogoSelector = '.step-container-v2__top-bar-wordpress-logo-wrapper';

		it( 'shows no logo and no Back button until the cart has loaded', () => {
			const { container } = renderAt( '/checkout/renew/12345' );

			expect( container.querySelector( wordPressLogoSelector ) ).not.toBeInTheDocument();
			expect( container.querySelector( '.akismet-logo' ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: 'Back' } ) ).not.toBeInTheDocument();
		} );

		it( 'shows the Akismet logo once the cart says it is an Akismet renewal', () => {
			const { container } = renderAt( '/checkout/renew/12345' );

			act( () => resolvedRenewalDataStore.set( { sitelessCheckoutType: 'akismet' } ) );

			expect( container.querySelector( '.akismet-logo' ) ).toBeVisible();
			expect( container.querySelector( wordPressLogoSelector ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: 'Back' } ) ).not.toBeInTheDocument();
		} );

		it( 'shows the Studio logo once the cart says it is a Studio renewal', () => {
			const { container } = renderAt( '/checkout/renew/12345' );

			act( () => resolvedRenewalDataStore.set( { sitelessCheckoutType: 'studio' } ) );

			expect( container.querySelector( '.masterbar__studio-logo' ) ).toBeVisible();
			expect( container.querySelector( wordPressLogoSelector ) ).not.toBeInTheDocument();
		} );

		it( 'shows the WordPress logo and Back button once the cart says it is a site renewal', () => {
			const { container } = renderAt( '/checkout/renew/12345' );

			act( () => resolvedRenewalDataStore.set( { sitelessCheckoutType: undefined } ) );

			expect( container.querySelector( wordPressLogoSelector ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Back' } ) ).toBeVisible();
		} );

		it( 'ignores the cart on other checkout paths', () => {
			resolvedRenewalDataStore.set( { sitelessCheckoutType: 'akismet' } );
			const { container } = renderAt( '/checkout/example.com' );

			expect( container.querySelector( wordPressLogoSelector ) ).toBeVisible();
			expect( container.querySelector( '.akismet-logo' ) ).not.toBeInTheDocument();
		} );
	} );
} );
