/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider, useRegisterPaymentMethodLoading } from '@automattic/composite-checkout';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { PaymentTabs } from '../payment-tabs';
import type { PaymentMethod } from '@automattic/composite-checkout';

const method = (
	id: string,
	label: string,
	activeContent?: PaymentMethod[ 'activeContent' ]
) => ( {
	id,
	paymentProcessorId: id,
	label,
	activeContent,
	submitButton: <button>Pay</button>,
	inactiveContent: label,
	getAriaLabel: () => label,
} );

function LoadingWallet() {
	const [ isLoading, setIsLoading ] = useState( true );
	useRegisterPaymentMethodLoading( 'google-pay', isLoading );
	return <button onClick={ () => setIsLoading( false ) }>Finish loading</button>;
}

describe.each( [ false, true ] )( 'PaymentTabs with isList %s', ( isList ) => {
	it( 'keeps the card form inert until the wallets load', async () => {
		const { container } = render(
			<CheckoutProvider
				paymentMethods={ [
					method( 'card', 'Card', <input aria-label="Cardholder name" /> ),
					method( 'google-pay', 'Google Pay' ),
				] }
				paymentProcessors={ {} }
				selectFirstAvailablePaymentMethod
			>
				<PaymentTabs isList={ isList } waitForPaymentMethodIds={ [ 'google-pay' ] } />
				<LoadingWallet />
			</CheckoutProvider>
		);
		const cardholderName = container.querySelector( 'input[aria-label="Cardholder name"]' );
		expect( cardholderName ).toBeInTheDocument();
		expect( cardholderName?.closest( '[inert]' ) ).not.toBeNull();

		await userEvent.click( screen.getByText( 'Finish loading' ) );

		expect( cardholderName?.closest( '[inert]' ) ).toBeNull();
	} );
} );
