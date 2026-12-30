import { emailStatsAlltimeTransform } from '../actions';

describe( 'emailStatsAlltimeTransform', () => {
	it( 'preserves tracking_disabled=true alongside total_sends and rate fields', () => {
		const result = emailStatsAlltimeTransform( {
			total_sends: 120,
			total_opens: 0,
			unique_opens: 0,
			opens_rate: null,
			clicks_rate: null,
			tracking_disabled: true,
		} );

		expect( result.rate ).toMatchObject( {
			total_sends: 120,
			total_opens: 0,
			unique_opens: 0,
			opens_rate: null,
			clicks_rate: null,
			tracking_disabled: true,
		} );
	} );

	it( 'treats a response without tracking_disabled as tracked', () => {
		const result = emailStatsAlltimeTransform( { total_sends: 120 } );

		expect( result.rate.tracking_disabled ).toBe( false );
	} );
} );
