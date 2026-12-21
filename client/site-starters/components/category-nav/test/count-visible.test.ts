import { countVisible } from '..';

// Four chips of 100px, 8px apart, with a 60px More button and a 120px one showing the selected
// category's name.
const widths = [ 100, 100, 100, 100 ];

describe( 'countVisible', () => {
	it( 'shows every chip when they all fit', () => {
		expect( countVisible( widths, 424, 60, 120, 0 ) ).toBe( 4 );
	} );

	it( 'leaves room for the More button when some chips overflow', () => {
		// 60 + 3 × 108 = 384 fits, a fourth chip doesn't.
		expect( countVisible( widths, 400, 60, 120, 0 ) ).toBe( 3 );
	} );

	it( 'makes room for the wider button when the selected chip is hidden', () => {
		// With the 120px button only two chips fit: 120 + 2 × 108 = 336.
		expect( countVisible( widths, 400, 60, 120, 3 ) ).toBe( 2 );
	} );

	it( 'always keeps the first chip', () => {
		expect( countVisible( widths, 50, 60, 120, 0 ) ).toBe( 1 );
	} );
} );
