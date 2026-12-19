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

const mocks = vi.hoisted( () => ( { issueLicense: vi.fn() } ) );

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

vi.mock( 'calypso/state/partner-portal/licenses/hooks/use-issue-license-mutation', () => ( {
	__esModule: true,
	default: () => ( { mutateAsync: mocks.issueLicense, isIdle: true } ),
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

const expectNothingIssued = () => expect( mocks.issueLicense ).not.toHaveBeenCalled();

describe.each( [
	[ 'PaymentMethodForm', PaymentMethodForm ],
	[ 'PaymentMethodAdd (legacy)', PaymentMethodAdd ],
] )( '%s license issuing', ( _name, Component ) => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it.each( [
		[
			'products=jetpack-backup-t1:2&site_id=123',
			'/partner-portal/issue-license?products=jetpack-backup-t1%3A2&site_id=123&review=true',
		],
		[
			'products=jetpack-backup-t1:2&site_id=123&source=dashboard',
			'/partner-portal/issue-license?products=jetpack-backup-t1%3A2&site_id=123&source=dashboard&review=true',
		],
		[ 'source=create-site&product=wpcom-hosting-business', '/partner-portal/create-site' ],
		[ 'products=jetpack-backup-t1:2&return=/partner-portal/licenses', '/partner-portal/licenses' ],
	] )( 'sends the partner from ?%s to confirm, issuing nothing', async ( query, target ) => {
		visit( query );

		// With a card already stored, on load.
		const { rerender, unmount } = renderPage( Component, true );
		rerender( <Component /> );
		expect( page.redirect ).toHaveBeenLastCalledWith( target );
		unmount();

		// Without one, only after adding it.
		vi.mocked( page.redirect ).mockClear();
		renderPage( Component, false );
		expect( page.redirect ).not.toHaveBeenCalled();
		await addCard();
		expect( page.redirect ).toHaveBeenLastCalledWith( target );

		expectNothingIssued();
	} );

	it( 'keeps redirecting a partner with a card through nested return URLs', () => {
		const nested =
			'/partner-portal/payment-methods/add?products=jetpack-scan:1&return=/partner-portal';
		visit( `products=jetpack-backup-t1:2&return=${ encodeURIComponent( nested ) }` );

		const { rerender } = renderPage( Component, true );
		expect( page.redirect ).toHaveBeenLastCalledWith( nested );

		window.history.replaceState( {}, '', nested );
		rerender( <Component /> );

		expectNothingIssued();
		expect( page.redirect ).toHaveBeenLastCalledWith( '/partner-portal' );
	} );
} );
