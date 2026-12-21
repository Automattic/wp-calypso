/**
 * @vitest-environment jsdom
 */
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { didPayChangeTotal, TotalChangedNotice, totalChangedStore } from '../total-changed-notice';

vi.mock( '@automattic/shopping-cart', () => ( {
	useShoppingCart: () => ( { responseCart: { total_cost_integer: 5100, currency: 'USD' } } ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => 13579,
} ) );

describe( 'didPayChangeTotal', () => {
	it( 'stops Pay when sending the details changed the total the shopper saw', () => {
		expect( didPayChangeTotal( { before: 4800, after: 5100 }, 4800 ) ).toBe( true );
	} );

	it( 'lets Pay go on when the total stayed the same', () => {
		expect( didPayChangeTotal( { before: 5100, after: 5100 }, 5100 ) ).toBe( false );
	} );

	it( 'ignores a change from an earlier Pay or from loading the page, already shown', () => {
		expect( didPayChangeTotal( { before: 4800, after: 5100 }, 5100 ) ).toBe( false );
		expect( didPayChangeTotal( { before: 4800, after: 5100 }, 4500 ) ).toBe( false );
	} );

	it( 'lets Pay go on when the details weren’t sent', () => {
		expect( didPayChangeTotal( null, 4800 ) ).toBe( false );
	} );
} );

describe( 'TotalChangedNotice', () => {
	afterEach( () => totalChangedStore.set( false ) );

	it( 'says nothing until Pay stops', () => {
		render( <TotalChangedNotice /> );
		expect( document.body ).not.toHaveTextContent( 'Nothing was charged' );
	} );

	it( 'gives the new total when Pay stops', () => {
		render( <TotalChangedNotice /> );
		act( () => totalChangedStore.set( true ) );
		expect( document.body ).toHaveTextContent( 'Nothing was charged. Your total is now $51' );
	} );
} );
