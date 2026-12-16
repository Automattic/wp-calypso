/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider, useTogglePaymentMethod } from '@automattic/composite-checkout';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { logStashEvent } from '../../../lib/analytics';
import { PaymentTabs } from '../payment-tabs';
import type { PaymentMethod } from '@automattic/composite-checkout';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../../../lib/analytics', () => ( { logStashEvent: vi.fn() } ) );

const method = ( id: string, label: string, extra: Partial< PaymentMethod > = {} ) => ( {
	id,
	paymentProcessorId: id,
	label,
	submitButton: <button>Pay</button>,
	inactiveContent: label,
	getAriaLabel: () => label,
	...extra,
} );

const googlePay = method( 'google-pay', 'Google Pay', { isInitiallyDisabled: true } );
const card = method( 'card', 'Card' );
const payPal = method( 'paypal-js', 'PayPal' );

function EnableGooglePay() {
	const togglePaymentMethod = useTogglePaymentMethod();
	return <button onClick={ () => togglePaymentMethod( 'google-pay', true ) }>Enable</button>;
}

const renderTabs = ( isList: boolean ) => {
	vi.mocked( recordTracksEvent ).mockClear();
	vi.mocked( logStashEvent ).mockClear();
	render(
		<CheckoutProvider
			paymentMethods={ [ googlePay, card, payPal ] }
			paymentProcessors={ {} }
			selectFirstAvailablePaymentMethod
		>
			<PaymentTabs isList={ isList } />
			<EnableGooglePay />
		</CheckoutProvider>
	);
	expect( screen.getByRole( 'radio', { name: 'Card' } ) ).toBeChecked();
	return userEvent.setup();
};

describe.each( [
	[ 'tiles', false ],
	[ 'list', true ],
] )( 'PaymentTabs as %s, when a wallet becomes available', ( _layout, isList ) => {
	it( 'selects the wallet when the buyer has not chosen a method', async () => {
		const user = renderTabs( isList );

		await user.click( screen.getByRole( 'button', { name: 'Enable' } ) );

		expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).toBeChecked();
	} );

	it( 'keeps the card when the buyer clicked it', async () => {
		const user = renderTabs( isList );
		await user.click( screen.getByRole( 'radio', { name: 'Card' } ) );

		await user.click( screen.getByRole( 'button', { name: 'Enable' } ) );

		expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).not.toBeChecked();
		expect( screen.getByRole( 'radio', { name: 'Card' } ) ).toBeChecked();
	} );

	it( 'records no switch when the buyer clicks the selected method', async () => {
		const user = renderTabs( isList );

		await user.click( screen.getByRole( 'radio', { name: 'Card' } ) );

		expect( recordTracksEvent ).not.toHaveBeenCalled();
		expect( logStashEvent ).not.toHaveBeenCalled();
	} );

	it( 'records one switch when the buyer picks another method', async () => {
		const user = renderTabs( isList );

		await user.click( screen.getByRole( 'radio', { name: 'PayPal' } ) );

		expect( screen.getByRole( 'radio', { name: 'PayPal' } ) ).toBeChecked();
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( logStashEvent ).toHaveBeenCalledTimes( 1 );
	} );
} );
