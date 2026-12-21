import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import {
	CheckoutFormSubmit,
	CheckoutProvider,
	CheckoutStep,
	CheckoutStepGroup,
} from '../src/public-api';
import { PaymentProcessorResponseType } from '../src/types';
import type { PaymentMethodSubmitButtonProps } from '../src/types';

function PayButton( { disabled, onClick }: PaymentMethodSubmitButtonProps ) {
	return (
		<button disabled={ disabled } onClick={ () => onClick?.( {} ) }>
			Pay
		</button>
	);
}

const paymentMethod = {
	id: 'mock',
	paymentProcessorId: 'mock',
	label: 'Mock method',
	activeContent: <div>Payment fields</div>,
	submitButton: <PayButton />,
	inactiveContent: 'Mock method',
	getAriaLabel: () => 'Mock method',
};

function renderSteps( {
	isOnePage,
	isContactValid = true,
	processor = vi.fn( async () => ( {
		type: PaymentProcessorResponseType.SUCCESS,
		payload: true,
	} ) ),
}: {
	isOnePage?: boolean;
	isContactValid?: boolean;
	processor?: () => Promise< { type: PaymentProcessorResponseType; payload: boolean } >;
} ) {
	const isContactComplete = vi.fn( () => isContactValid );
	render(
		<CheckoutProvider
			paymentMethods={ [ paymentMethod ] }
			paymentProcessors={ { mock: processor } }
			selectFirstAvailablePaymentMethod
		>
			<CheckoutStepGroup isOnePage={ isOnePage }>
				<CheckoutStep
					stepId="contact"
					titleContent="Contact"
					activeStepContent={ <div>Contact fields</div> }
					isCompleteCallback={ isContactComplete }
				/>
				<CheckoutStep
					stepId="payment"
					titleContent="Payment"
					activeStepContent={ <div>Payment step fields</div> }
					isCompleteCallback={ () => true }
					skipValidationOnSubmit
				/>
				<CheckoutFormSubmit />
			</CheckoutStepGroup>
		</CheckoutProvider>
	);
	return { isContactComplete, processor };
}

describe( 'CheckoutStepGroup isOnePage', () => {
	it( 'shows only the active step, with a Continue button, by default', () => {
		renderSteps( {} );
		expect( screen.getByTestId( 'contact--visible' ) ).toBeVisible();
		expect( screen.queryByTestId( 'payment--visible' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Continue to the next step' } ) ).toBeVisible();
	} );

	it( 'keeps the last step open beside the active one, with no Continue button', () => {
		renderSteps( { isOnePage: true } );
		expect( screen.getByTestId( 'contact--visible' ) ).toBeVisible();
		expect( screen.getByTestId( 'payment--visible' ) ).toBeVisible();
		expect( screen.queryByText( 'Continue' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Pay' } ) ).toBeEnabled();
	} );

	it( 'checks the active step before paying', async () => {
		const user = userEvent.setup();
		const { isContactComplete, processor } = renderSteps( { isOnePage: true } );
		await user.click( screen.getByRole( 'button', { name: 'Pay' } ) );
		await waitFor( () => expect( processor ).toHaveBeenCalled() );
		expect( isContactComplete ).toHaveBeenCalled();
	} );

	it( 'does not pay when the active step is not complete', async () => {
		const user = userEvent.setup();
		const { isContactComplete, processor } = renderSteps( {
			isOnePage: true,
			isContactValid: false,
		} );
		await user.click( screen.getByRole( 'button', { name: 'Pay' } ) );
		await waitFor( () => expect( isContactComplete ).toHaveBeenCalled() );
		expect( processor ).not.toHaveBeenCalled();
	} );
} );
