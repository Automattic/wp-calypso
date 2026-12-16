/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { render } from '../../../../test-utils';
import NewReferralNotice from '../new-referral-notice';

const mockUseSearch = vi.fn();
const mockNavigate = vi.fn();

vi.mock( '../../../../app-a4a/routes/referrals/route', () => ( {
	earnReferralsRoute: { useSearch: () => mockUseSearch() },
} ) );

vi.mock( '@tanstack/react-router', async () => ( {
	...( await vi.importActual< typeof import( '@tanstack/react-router' ) >(
		'@tanstack/react-router'
	) ),
	useNavigate: () => mockNavigate,
} ) );

const CHECKOUT_URL = 'https://wordpress.com/checkout/agency/referral?referral_blog_id=1';

describe( 'NewReferralNotice', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	test( 'confirms a sent referral with the client’s email', async () => {
		mockUseSearch.mockReturnValue( {
			new_referral_order_email: 'client@example.com',
			new_referral_order_checkout_url: CHECKOUT_URL,
			flow_type: 'send',
		} );
		render( <NewReferralNotice /> );

		expect( await screen.findByText( 'Referral sent to client@example.com' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Copy link' } ) ).toBeVisible();
	} );

	test( 'confirms a copied link', async () => {
		mockUseSearch.mockReturnValue( {
			new_referral_order_email: 'client@example.com',
			new_referral_order_checkout_url: CHECKOUT_URL,
			flow_type: 'copy',
			link_copied: true,
		} );
		render( <NewReferralNotice /> );

		expect(
			await screen.findByText( 'The referral link has been copied to your clipboard!' )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Copy link again' } ) ).toBeVisible();
	} );

	test( 'offers to copy the link when the browser refused the copy', async () => {
		mockUseSearch.mockReturnValue( {
			new_referral_order_email: 'client@example.com',
			new_referral_order_checkout_url: CHECKOUT_URL,
			flow_type: 'copy',
			link_copied: false,
		} );
		render( <NewReferralNotice /> );

		expect( await screen.findByText( 'Your referral link is ready to share.' ) ).toBeVisible();
		expect( screen.queryByText( /copied to your clipboard/ ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Copy link' } ) ).toBeVisible();
	} );

	test( 'confirms a sent referral without the copy button when the link is missing', async () => {
		mockUseSearch.mockReturnValue( {
			new_referral_order_email: 'client@example.com',
			flow_type: 'send',
		} );
		render( <NewReferralNotice /> );

		expect( await screen.findByText( 'Referral sent to client@example.com' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /Copy link/ } ) ).not.toBeInTheDocument();
	} );

	test( 'shows nothing without the client’s email', () => {
		mockUseSearch.mockReturnValue( { new_referral_order_checkout_url: CHECKOUT_URL } );
		render( <NewReferralNotice /> );

		expect( screen.queryByText( /Referral sent/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: /Copy link/ } ) ).not.toBeInTheDocument();
	} );

	test( 'clears the request from the URL on Dismiss', async () => {
		mockUseSearch.mockReturnValue( {
			new_referral_order_email: 'client@example.com',
			new_referral_order_checkout_url: CHECKOUT_URL,
			flow_type: 'send',
		} );
		render( <NewReferralNotice /> );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Dismiss' } ) );

		expect( mockNavigate ).toHaveBeenCalledWith( { to: '/referrals', search: {}, replace: true } );
	} );
} );
