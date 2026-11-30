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
};

vi.mock( '@automattic/composite-checkout', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/composite-checkout' ) >() ),
	usePaymentMethodId: () => [ state.methodId, vi.fn() ],
	useNextIncompleteStepId: () => state.nextIncompleteStepId,
	useFormStatus: () => ( { formStatus: 'ready' } ),
} ) );

function renderGate() {
	const makeStepActive = vi.fn();
	const store = {
		state: { activeStepNumber: state.activeStepNumber },
		subscription: { subscribe: () => () => undefined },
		actions: { makeStepActive, getStepNumberFromId: () => 2 },
	} as unknown as CheckoutStepGroupStore;
	render(
		<ThemeProvider theme={ checkoutTheme }>
			<WalletDetailsFirst store={ store }>
				<button>Pay</button>
			</WalletDetailsFirst>
		</ThemeProvider>
	);
	return makeStepActive;
}

describe( 'WalletDetailsFirst', () => {
	beforeEach( () => {
		state.methodId = 'apple-pay';
		state.nextIncompleteStepId = 'contact-form';
		state.activeStepNumber = 2;
	} );

	it( 'asks for the details before a wallet opens its sheet', async () => {
		const makeStepActive = renderGate();
		expect( screen.queryByRole( 'button', { name: 'Pay' } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( makeStepActive ).toHaveBeenCalledWith( 'payment-method-step' );
	} );

	it( 'shows the wallet’s own button once the details are complete', () => {
		state.nextIncompleteStepId = 'payment-method-step';
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
	} );

	it( 'leaves a card payment alone', () => {
		state.methodId = 'card';
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
	} );

	it( 'asks for the details again while they’re reopened with Edit', () => {
		state.nextIncompleteStepId = undefined;
		state.activeStepNumber = 1;
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
	} );
} );
