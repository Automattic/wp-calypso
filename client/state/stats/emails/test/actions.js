import { emailStatsAlltimeTransform } from '../actions';

describe( 'emailStatsAlltimeTransform', () => {
	it( 'preserves tracking_disabled=true alongside total_sends and rate fields', () => {
		const result = emailStatsAlltimeTransform( {
			total_sends: 120,
			total_opens: 0,
			unique_opens: 0,
			opens_rate: null,
			tracking_disabled: true,
		} );

		expect( result.rate ).toMatchObject( {
			total_sends: 120,
			total_opens: 0,
			unique_opens: 0,
			opens_rate: null,
			tracking_disabled: true,
		} );
	} );

	it( 'preserves tracking_disabled=false and defaults missing flag to false', () => {
		expect(
			emailStatsAlltimeTransform( {
				total_sends: 120,
				total_clicks: 10,
				unique_clicks: 8,
				clicks_rate: 0.0667,
				tracking_disabled: false,
			} ).rate
		).toMatchObject( {
			total_sends: 120,
			clicks_rate: 0.0667,
			tracking_disabled: false,
		} );

		expect(
			emailStatsAlltimeTransform( {
				total_sends: 120,
			} ).rate.tracking_disabled
		).toBe( false );
	} );
} );
