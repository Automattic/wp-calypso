/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { QueryClient, hydrate } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'redux';
import { vi } from 'vitest';
import { errorNotice, infoNotice } from 'calypso/state/notices/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import WPCOMAtomicHosting from '../primary/wpcom-atomic-hosting';
import type { ReactNode } from 'react';

const mocks = vi.hoisted( () => ( { post: vi.fn() } ) );

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: Object.assign( vi.fn(), { redirect: vi.fn() } ),
} ) );

vi.mock( 'calypso/lib/wp', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/lib/wp' ) >( 'calypso/lib/wp' ) ),
	wpcomJetpackLicensing: { req: { post: mocks.post } },
} ) );

vi.mock( 'calypso/state/partner-portal/licenses/hooks/use-products-query', () => ( {
	__esModule: true,
	default: () => ( { data: [] } ),
} ) );

vi.mock( 'calypso/state/notices/actions', () => ( {
	errorNotice: vi.fn( () => ( { type: 'TEST_NOTICE' } ) ),
	infoNotice: vi.fn( () => ( { type: 'TEST_NOTICE' } ) ),
} ) );

vi.mock( '../layout', () => ( {
	__esModule: true,
	default: ( { children }: { children: ReactNode } ) => children,
} ) );

const renderPage = ( queryClient = new QueryClient() ) => {
	const state = {
		partnerPortal: { partner: { current: { has_valid_payment_method: true } } },
		currentUser: { user: { jetpack_partner_types: [ 'agency' ] } },
	};
	const { unmount } = renderWithProvider( <WPCOMAtomicHosting />, {
		store: createStore( () => state ),
		queryClient,
	} );
	const [ business, commerce ] = screen.getAllByRole( 'button', { name: /^Get / } );

	return { business, commerce, unmount };
};

describe( 'WPCOMAtomicHosting', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'keeps both plan buttons disabled until the license is issued, then opens the dashboard', async () => {
		let resolveRequest: ( license: object ) => void = () => {};
		mocks.post.mockReturnValue( new Promise( ( resolve ) => ( resolveRequest = resolve ) ) );
		const { business, commerce } = renderPage();

		await userEvent.click( business );
		await userEvent.click( business );
		await userEvent.click( commerce );

		expect( mocks.post ).toHaveBeenCalledTimes( 1 );
		expect( business ).toBeDisabled();
		expect( commerce ).toBeDisabled();
		expect( business ).toHaveClass( 'is-busy' );
		expect( commerce ).not.toHaveClass( 'is-busy' );
		expect( infoNotice ).not.toHaveBeenCalled();
		expect( page.redirect ).not.toHaveBeenCalled();

		await act( async () => resolveRequest( { license_key: 'key' } ) );

		await waitFor( () =>
			expect( page.redirect ).toHaveBeenCalledWith( '/dashboard?provisioning=true' )
		);
		expect( infoNotice ).toHaveBeenCalledTimes( 1 );
		// The dashboard takes a moment to load, so the buttons must not come back.
		expect( business ).toBeDisabled();
		expect( commerce ).toBeDisabled();
	} );

	it( 'ignores a second click in the same tick, on either plan', async () => {
		mocks.post.mockReturnValue( new Promise( () => {} ) );
		const { business, commerce } = renderPage();

		await act( async () => {
			business.click();
			business.click();
			commerce.click();
		} );

		expect( mocks.post ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'shows the error and enables the buttons again when the request fails', async () => {
		mocks.post.mockRejectedValue( new Error( 'License refused.' ) );
		const { business, commerce } = renderPage();

		await userEvent.click( business );

		await waitFor( () => expect( errorNotice ).toHaveBeenCalledWith( 'License refused.' ) );
		await waitFor( () => expect( business ).toBeEnabled() );
		expect( commerce ).toBeEnabled();
		expect( infoNotice ).not.toHaveBeenCalled();
		expect( page.redirect ).not.toHaveBeenCalled();
	} );

	it( 'keeps the buttons disabled for a partner who leaves and comes back before the request finishes', async () => {
		mocks.post.mockReturnValue( new Promise( () => {} ) );
		const queryClient = new QueryClient();
		const firstVisit = renderPage( queryClient );
		await userEvent.click( firstVisit.commerce );
		firstVisit.unmount();

		const { business, commerce } = renderPage( queryClient );

		expect( business ).toBeDisabled();
		expect( commerce ).toBeDisabled();
		expect( commerce ).toHaveClass( 'is-busy' );
	} );

	it( 'ignores a paused request restored from storage, which never finishes', () => {
		const queryClient = new QueryClient();
		hydrate( queryClient, {
			mutations: [
				{
					mutationKey: [ 'partner-portal', 'issue-license' ],
					state: {
						status: 'pending',
						isPaused: true,
						variables: { product: 'wpcom-hosting-business', quantity: 1 },
					},
				},
			],
		} );

		const { business } = renderPage( queryClient );

		expect( business ).toBeEnabled();
	} );
} );
