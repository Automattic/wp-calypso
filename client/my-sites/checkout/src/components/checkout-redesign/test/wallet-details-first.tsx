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
	taxLocation: {} as { country_code?: string; postal_code?: string },
	contact: { countryCode: 'AU', postalCode: '4223' },
};

vi.mock( '@automattic/shopping-cart', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/shopping-cart' ) >() ),
	useShoppingCart: () => ( { responseCart: { tax: { location: state.taxLocation } } } ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => 13579,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/lib/checkout-stores', () => ( {
	useContactDetails: () => ( {
		countryCode: { value: state.contact.countryCode },
		postalCode: { value: state.contact.postalCode },
	} ),
} ) );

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
		state.taxLocation = {};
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

	it( 'shows PayPal’s own button straight away: pressing it checks the details', () => {
		state.methodId = 'paypal-js';
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Continue' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows the wallet’s own button when the cart’s tax already comes from this address', () => {
		state.taxLocation = { country_code: 'AU', postal_code: '4223' };
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeVisible();
	} );

	it( 'waits when the address in the form isn’t the one the tax comes from', () => {
		state.taxLocation = { country_code: 'AU', postal_code: '2000' };
		renderGate();
		expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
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
