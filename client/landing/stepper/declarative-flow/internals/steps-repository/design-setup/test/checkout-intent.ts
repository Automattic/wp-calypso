/**
 * @vitest-environment jsdom
 */
import { consumeDesignCheckoutIntent, createDesignCheckoutIntent } from '../checkout-intent';

describe( 'design checkout intent', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'matches the site, design and token stored before checkout only once', () => {
		const token = createDesignCheckoutIntent( 1, 'assembler' );

		expect( consumeDesignCheckoutIntent( 1, 'assembler', token ) ).toBe( true );
		expect( consumeDesignCheckoutIntent( 1, 'assembler', token ) ).toBe( false );
	} );

	it( 'rejects another site, design or token, and keeps the intent for the real return', () => {
		const token = createDesignCheckoutIntent( 1, 'assembler' );

		expect( consumeDesignCheckoutIntent( 2, 'assembler', token ) ).toBe( false );
		expect( consumeDesignCheckoutIntent( 1, 'twentytwentyfour', token ) ).toBe( false );
		expect( consumeDesignCheckoutIntent( 1, 'assembler', 'forged' ) ).toBe( false );
		expect( consumeDesignCheckoutIntent( 1, 'assembler', token ) ).toBe( true );
	} );
} );
