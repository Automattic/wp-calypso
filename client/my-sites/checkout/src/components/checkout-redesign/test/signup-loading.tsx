/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import { SignupLoadingSummary } from '../signup-loading';

const PLAN_TERMS = '.checkout-redesign-loading__terms';

describe( 'SignupLoadingSummary', () => {
	it.each( [ true, false ] )( 'has the plan’s place by default (wide = %s)', ( isWide ) => {
		const { container } = render( <SignupLoadingSummary isLargeViewport={ isWide } /> );
		expect( container.querySelector( PLAN_TERMS ) ).toBeInTheDocument();
	} );

	it.each( [ true, false ] )(
		'has no plan when only domains are bought (wide = %s)',
		( isWide ) => {
			const { container } = render(
				<SignupLoadingSummary isLargeViewport={ isWide } hasPlan={ false } />
			);
			expect( container.querySelector( PLAN_TERMS ) ).not.toBeInTheDocument();
			expect( container.querySelector( '.checkout-redesign-cart-cards__card' ) ).toBeNull();
			expect( container.querySelector( '.checkout-redesign-loading__bar' ) ).toBeInTheDocument();
		}
	);
} );
