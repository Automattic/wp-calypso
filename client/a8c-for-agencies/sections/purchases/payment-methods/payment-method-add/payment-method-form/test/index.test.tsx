/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import PaymentMethodForm from '../index';
import type { ReactNode } from 'react';

const mocks = vi.hoisted( () => ( {
	issueAndAssignLicenses: vi.fn(),
	paymentMethodRequired: true,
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

vi.mock(
	'calypso/a8c-for-agencies/sections/marketplace/products-overview/hooks/use-issue-and-assign-licenses',
	() => ( {
		__esModule: true,
		default: () => ( {
			issueAndAssignLicenses: mocks.issueAndAssignLicenses,
			isReady: true,
		} ),
	} )
);

vi.mock( '../../../hooks/use-payment-method', () => ( {
	__esModule: true,
	default: () => ( { paymentMethodRequired: mocks.paymentMethodRequired } ),
} ) );

vi.mock( '../../../hooks/use-stored-cards', () => ( {
	__esModule: true,
	default: () => ( { refetch: vi.fn() } ),
} ) );

vi.mock( '../../../hooks/use-create-stored-credit-card', () => ( {
	useCreateStoredCreditCardMethod: () => null,
} ) );

vi.mock( '../../../hooks/use-assign-new-card-processor', () => ( {
	useAssignNewCardProcessor: () => vi.fn(),
} ) );

vi.mock( '../../../hooks/use-return-url', () => ( {
	useReturnUrl: vi.fn(),
} ) );

describe( 'PaymentMethodForm', () => {
	beforeEach( () => {
		mocks.issueAndAssignLicenses.mockClear();
		window.history.replaceState(
			{},
			'',
			'/purchases/payment-methods/add?products=jetpack-complete:3'
		);
	} );

	it( 'does not issue the products in the URL on load when a card is already stored', () => {
		mocks.paymentMethodRequired = false;

		renderWithProvider( <PaymentMethodForm /> );

		expect( mocks.issueAndAssignLicenses ).not.toHaveBeenCalled();
	} );

	it( 'issues the products in the URL once after a card is added in the form', async () => {
		mocks.paymentMethodRequired = true;

		const { rerender } = renderWithProvider( <PaymentMethodForm /> );

		expect( mocks.issueAndAssignLicenses ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Card added' } ) );

		expect( mocks.issueAndAssignLicenses ).not.toHaveBeenCalled();

		mocks.paymentMethodRequired = false;
		rerender( <PaymentMethodForm /> );

		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledTimes( 1 );
		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledWith( [
			{ slug: 'jetpack-complete', quantity: 3 },
		] );

		rerender( <PaymentMethodForm /> );

		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'issues the products in the URL once after another card is added when one is already stored', async () => {
		mocks.paymentMethodRequired = false;

		renderWithProvider( <PaymentMethodForm /> );

		expect( mocks.issueAndAssignLicenses ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Card added' } ) );

		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledTimes( 1 );
	} );
} );
