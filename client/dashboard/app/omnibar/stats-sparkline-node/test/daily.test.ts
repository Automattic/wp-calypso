import { barShares } from '../daily';

describe( 'barShares', () => {
	test.each( [
		[ 'scales each day against the busiest one', [ 50, 100 ], [ 0.5, 1 ] ],
		[ 'keeps a sliver for a day with no views', [ 100, 0 ], [ 1, 0.04 ] ],
		[
			'keeps a sliver for every day of a site with no views yet',
			[ 0, 0, 0 ],
			[ 0.04, 0.04, 0.04 ],
		],
	] )( '%s', ( _name, views, shares ) => {
		expect( barShares( views ) ).toEqual( shares );
	} );
} );
