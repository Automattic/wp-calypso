/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'redux';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import PaymentMethodForm from '../payment-method-form';
import PaymentMethodAdd from '../primary/payment-method-add';
import type { ComponentType, ReactNode } from 'react';

const mocks = vi.hoisted( () => ( {
	issueAndAssignLicenses: vi.fn(),
	issueLicenses: vi.fn(),
	hasStableCallback: false,
} ) );

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: Object.assign( vi.fn(), { redirect: vi.fn() } ),
} ) );

vi.mock( '@automattic/calypso-stripe', () => ( {
	StripeHookProvider: ( { children }: { children: ReactNode } ) => children,
	useStripe: () => ( {
		isStripeLoading: false,
		stripeLoadingError: null,
		stripeConfiguration: null,
		stripe: null,
	} ),
} ) );

vi.mock( '@automattic/composite-checkout', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/composite-checkout' ) >(
		'@automattic/composite-checkout'
	) ),
	CheckoutProvider: ( {
		children,
		onPaymentComplete,
	}: {
		children: ReactNode;
		onPaymentComplete: () => void;
	} ) => (
		<>
			{ children }
			<button onClick={ onPaymentComplete }>Card added</button>
		</>
	),
	CheckoutFormSubmit: () => null,
	useFormStatus: () => ( { formStatus: 'ready' } ),
} ) );

vi.mock( '@stripe/react-stripe-js', () => ( {
	CardElement: () => null,
	useElements: () => null,
} ) );

vi.mock( '@wordpress/data', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' ) ),
	useSelect: () => false,
} ) );

vi.mock( 'calypso/jetpack-cloud/sections/partner-portal/hooks', () => ( {
	useReturnUrl: vi.fn(),
	// A new function every render by default, as in the real hook.
	useIssueAndAssignLicenses: () => ( {
		issueAndAssignLicenses: mocks.hasStableCallback
			? mocks.issueAndAssignLicenses
			: ( ...args: unknown[] ) => mocks.issueAndAssignLicenses( ...args ),
		isReady: true,
	} ),
} ) );

vi.mock( '../hooks/use-issue-licenses', () => ( {
	__esModule: true,
	default: () => ( { issueLicenses: mocks.issueLicenses, isReady: true } ),
} ) );

vi.mock( '../payment-methods/hooks/use-create-stored-credit-card', () => ( {
	useCreateStoredCreditCardMethod: () => null,
} ) );

vi.mock( '../layout', () => ( {
	__esModule: true,
	default: ( { children }: { children: ReactNode } ) => children,
} ) );

vi.mock( '../assign-license-step-progress', () => ( {
	__esModule: true,
	default: () => null,
} ) );

vi.mock( 'calypso/state/partner-portal/stored-cards/actions', () => ( {
	fetchStoredCards: () => ( { type: 'TEST_CARDS_FETCHED' } ),
} ) );

const visit = ( query: string ) =>
	window.history.replaceState( {}, '', `/partner-portal/payment-methods/add?${ query }` );

const createPartnerStore = ( hasCard: boolean ) => {
	const getState = ( hasValidPaymentMethod: boolean ) => ( {
		partnerPortal: {
			partner: {
				isPartnerOAuthTokenLoaded: true,
				current: { partner_type: 'agency', has_valid_payment_method: hasValidPaymentMethod },
			},
		},
		sites: { items: {} },
		currentUser: { user: { jetpack_partner_types: [ 'agency' ] } },
	} );

	return createStore( ( state = getState( hasCard ), action: { type: string } ) =>
		action.type === 'TEST_CARDS_FETCHED' ? getState( true ) : state
	);
};

const renderPage = ( Component: ComponentType, hasCard: boolean ) =>
	renderWithProvider( <Component />, { store: createPartnerStore( hasCard ) } );

const addCard = () => userEvent.click( screen.getByRole( 'button', { name: 'Card added' } ) );

const expectNothingIssued = () => {
	expect( mocks.issueAndAssignLicenses ).not.toHaveBeenCalled();
	expect( mocks.issueLicenses ).not.toHaveBeenCalled();
};

describe.each( [
	[ 'PaymentMethodForm', PaymentMethodForm ],
	[ 'PaymentMethodAdd (legacy)', PaymentMethodAdd ],
] )( '%s license issuing', ( _name, Component ) => {
	beforeEach( () => {
		vi.clearAllMocks();
		mocks.hasStableCallback = false;
	} );

	it.each( [
		[
			'products=jetpack-backup-t1:2&site_id=123',
			'/partner-portal/issue-license?products=jetpack-backup-t1%3A2&site_id=123',
		],
		[ 'source=create-site&product=wpcom-hosting-business', '/partner-portal/create-site' ],
		[ 'products=jetpack-backup-t1:2&return=/partner-portal/licenses', '/partner-portal/licenses' ],
	] )( 'sends a partner with a card from ?%s to confirm, issuing nothing', ( query, target ) => {
		visit( query );

		const { rerender } = renderPage( Component, true );
		rerender( <Component /> );

		expectNothingIssued();
		expect( page.redirect ).toHaveBeenCalledTimes( 1 );
		expect( page.redirect ).toHaveBeenCalledWith( target );
	} );

	it.each( [ false, true ] )(
		'keeps redirecting a partner with a card through nested return URLs (stable callback: %s)',
		( hasStableCallback ) => {
			mocks.hasStableCallback = hasStableCallback;
			const nested =
				'/partner-portal/payment-methods/add?products=jetpack-scan:1&return=/partner-portal';
			visit( `products=jetpack-backup-t1:2&return=${ encodeURIComponent( nested ) }` );

			const { rerender } = renderPage( Component, true );
			expect( page.redirect ).toHaveBeenLastCalledWith( nested );

			window.history.replaceState( {}, '', nested );
			rerender( <Component /> );

			expectNothingIssued();
			expect( page.redirect ).toHaveBeenLastCalledWith( '/partner-portal' );
		}
	);

	it( 'does not issue products from a URL the partner was redirected to after adding a card', async () => {
		visit( 'return=/partner-portal/payment-methods/add' );

		const { rerender } = renderPage( Component, false );
		await addCard();

		visit( 'products=jetpack-backup-t1:2' );
		rerender( <Component /> );

		expectNothingIssued();
		expect( page.redirect ).toHaveBeenLastCalledWith(
			'/partner-portal/issue-license?products=jetpack-backup-t1%3A2'
		);
	} );

	it( 'issues the selected products once, after a card is added', async () => {
		visit( 'products=jetpack-backup-t1:2' );

		const { rerender } = renderPage( Component, false );
		expectNothingIssued();

		await addCard();
		rerender( <Component /> );

		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledTimes( 1 );
		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledWith( [
			{ slug: 'jetpack-backup-t1', quantity: 2 },
		] );
		expect( page.redirect ).not.toHaveBeenCalled();
	} );

	it( 'issues the site creation license once, after a card is added', async () => {
		visit( 'source=create-site&product=wpcom-hosting-business' );

		const { rerender } = renderPage( Component, false );
		expectNothingIssued();

		await addCard();
		rerender( <Component /> );

		expect( mocks.issueLicenses ).toHaveBeenCalledTimes( 1 );
		expect( mocks.issueLicenses ).toHaveBeenCalledWith( [
			{ slug: 'wpcom-hosting-business', quantity: 1 },
		] );
		expect( page ).toHaveBeenCalledWith( '/dashboard?provisioning=true' );
	} );
} );
