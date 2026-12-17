/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider } from '@automattic/composite-checkout';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { PaymentTabs } from '../payment-tabs';
import type { PaymentMethod } from '@automattic/composite-checkout';

vi.mock( '../saved-card', () => ( {
	SavedCardContent: ( { method }: { method: PaymentMethod } ) => method.label,
	SavedCardEdit: () => null,
} ) );

const method = ( id: string, label: string ): PaymentMethod => ( {
	id,
	paymentProcessorId: id,
	label,
	submitButton: <button>Pay</button>,
	inactiveContent: label,
	getAriaLabel: () => label,
} );

it( 'keeps saved cards above the other payment methods in list view', () => {
	const { container } = render(
		<CheckoutProvider
			paymentMethods={ [ method( 'existingCard-111', 'Saved card' ), method( 'card', 'Card' ) ] }
			paymentProcessors={ {} }
			selectFirstAvailablePaymentMethod
		>
			<PaymentTabs isList />
		</CheckoutProvider>
	);
	expect( screen.getByRole( 'radio', { name: 'Saved card' } ) ).toHaveAttribute(
		'aria-checked',
		'true'
	);
	expect( container.querySelector( '.checkout-redesign-payment-list' ) ).not.toContainElement(
		screen.getByText( 'Saved card' )
	);
	expect( screen.queryByRole( 'button', { name: /^Remove/ } ) ).not.toBeInTheDocument();
} );
