/**
 * @vitest-environment jsdom
 */
import { checkoutTheme } from '@automattic/composite-checkout';
import { ThemeProvider } from '@emotion/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { WalletDetailsFirst } from '../wallet-details-first';
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';

const state = {
	methodId: 'apple-pay',
	nextIncompleteStepId: 'contact-form' as string | undefined,
	activeStepNumber: 2,
	isContactStepComplete: false,
	isTaxPending: true,
};

vi.mock( '../use-form-tax-location', () => ( {
	useIsTaxPending: () => state.isTaxPending,
} ) );

vi.mock( '@automattic/composite-checkout', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/composite-checkout' ) >() ),
	usePaymentMethodId: () => [ state.methodId, vi.fn() ],
	useNextIncompleteStepId: () => state.nextIncompleteStepId,
	useFormStatus: () => ( { formStatus: 'ready' } ),
} ) );

function renderGate() {
	const makeStepActive = vi.fn();
	const completeContactStep = vi.fn();
	const store = {
		state: {
			activeStepNumber: state.activeStepNumber,
			stepCompleteStatus: { 1: state.isContactStepComplete },
		},
		subscription: { subscribe: () => () => undefined },
		actions: {
			makeStepActive,
			getStepNumberFromId: ( id: string ) => ( id === 'contact-form' ? 1 : 2 ),
			getStepCompleteCallback: () => completeContactStep,
		},
	} as unknown as CheckoutStepGroupStore;
	render(
		<ThemeProvider theme={ checkoutTheme }>
			<WalletDetailsFirst store={ store }>
				<button>Pay</button>
			</WalletDetailsFirst>
		</ThemeProvider>
	);
	return { makeStepActive, completeContactStep };
}

describe( 'WalletDetailsFirst', () => {
	beforeEach( () => {
		state.methodId = 'apple-pay';
		state.nextIncompleteStepId = 'contact-form';
		state.activeStepNumber = 2;
		state.isContactStepComplete = false;
		state.isTaxPending = true;
	} );

	it( 'asks for the details before a wallet opens its sheet', async () => {
		const { makeStepActive } = renderGate();
		expect( screen.queryByRole( 'button', { name: 'Pay' } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( makeStepActive ).toHaveBeenCalledWith( 'payment-method-step' );
	} );

	it( 'shows the wallet’s own button once the details are checked and the tax is theirs', () => {
		state.nextIncompleteStepId = 'payment-method-step';
		state.isContactStepComplete = true;
		state.isTaxPending = false;
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
	} );

	it( 'waits for the details to be checked even when the tax already comes from them', () => {
		state.isTaxPending = false;
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
	} );

	it( 'checks the details again when they changed after being checked', async () => {
		state.nextIncompleteStepId = 'payment-method-step';
		state.isContactStepComplete = true;
		const { makeStepActive, completeContactStep } = renderGate();
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( completeContactStep ).toHaveBeenCalled();
		expect( makeStepActive ).not.toHaveBeenCalled();
	} );

	it( 'shows PayPal’s own button straight away: pressing it checks the details', () => {
		state.methodId = 'paypal-js';
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Continue' } ) ).not.toBeInTheDocument();
	} );

	it( 'leaves a card payment alone', () => {
		state.methodId = 'card';
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
	} );

	it( 'asks for the details again while they’re reopened with Edit', () => {
		state.nextIncompleteStepId = undefined;
		state.activeStepNumber = 1;
		state.isTaxPending = false;
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
	} );
} );
