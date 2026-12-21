import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { buildCartItem } from '../../../test-helpers/factories/cart';
import { TestDomainSearchWithCart } from '../../../test-helpers/renderer';
import { MockMutation } from '../../../test-helpers/utils';
import { MiniCart } from '../mini-cart';

describe( 'MiniCart', () => {
	it( 'renders the domain count and total price', () => {
		render(
			<TestDomainSearchWithCart
				initialCartItems={ [
					buildCartItem( { salePrice: '$90' } ),
					buildCartItem( { salePrice: undefined, price: '$10' } ),
				] }
			>
				<MiniCart />
			</TestDomainSearchWithCart>
		);

		expect(
			screen.getByLabelText( '2 domains selected. $100 total price. Click to view the cart' )
		).toBeInTheDocument();
	} );

	it( 'shows the View cart button by default', () => {
		render(
			<TestDomainSearchWithCart initialCartItems={ [ buildCartItem() ] }>
				<MiniCart />
			</TestDomainSearchWithCart>
		);

		expect( screen.getByText( 'View cart' ) ).toBeInTheDocument();
	} );

	it( 'leaves out only the View cart button when the flow hides it', () => {
		render(
			<TestDomainSearchWithCart
				initialCartItems={ [ buildCartItem() ] }
				config={ { hideViewCartButton: true } }
			>
				<MiniCart />
			</TestDomainSearchWithCart>
		);

		expect( screen.queryByText( 'View cart' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Continue' ) ).toBeInTheDocument();
		expect( screen.getByLabelText( /Click to view the cart/ ) ).toBeInTheDocument();
	} );

	it( 'calls onContinue when the continue button is clicked', async () => {
		const fireEvent = userEvent.setup();
		const onContinue = vi.fn();

		render(
			<TestDomainSearchWithCart initialCartItems={ [ buildCartItem() ] } events={ { onContinue } }>
				<MiniCart />
			</TestDomainSearchWithCart>
		);

		await fireEvent.click( await screen.findByRole( 'button', { name: 'Continue' } ) );

		expect( onContinue ).toHaveBeenCalled();
	} );

	it( 'disables the continue button when there is a mutation in progress', async () => {
		const fireEvent = userEvent.setup();

		const mutation = Promise.withResolvers< void >();

		render(
			<TestDomainSearchWithCart initialCartItems={ [ buildCartItem() ] }>
				<MockMutation mutationPromise={ mutation.promise } />
				<MiniCart />
			</TestDomainSearchWithCart>
		);

		await fireEvent.click( await screen.findByRole( 'button', { name: 'Click me' } ) );

		expect( await screen.findByRole( 'button', { name: 'Continue' } ) ).toBeDisabled();

		mutation.resolve();
	} );
} );
