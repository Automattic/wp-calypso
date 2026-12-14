import { parseExampleRunEntry } from '../example-run-entry';

describe( 'example-run-entry', () => {
	it( 'refuses a malformed, repeated or conflicting entry value', () => {
		expect( parseExampleRunEntry( '?example=talks-test&site_id=1&siteId=1' ) ).toEqual( {
			kind: 'start',
			exampleKey: 'talks-test',
			siteId: 1,
		} );

		const badSiteIds = [
			'',
			'0',
			'-1',
			'1.5',
			'1e3',
			'0x10',
			'012',
			' 12',
			'12abc',
			'9007199254740992',
		];

		for ( const badId of badSiteIds ) {
			expect(
				parseExampleRunEntry( `?example=talks-test&site_id=${ encodeURIComponent( badId ) }` )
			).toEqual( { kind: 'refused', reason: 'invalid_site_id' } );

			expect(
				parseExampleRunEntry( `?example=talks-test&siteId=${ encodeURIComponent( badId ) }` )
			).toEqual( { kind: 'refused', reason: 'invalid_site_id' } );
		}

		expect( parseExampleRunEntry( '?example=talks-test&site_id=1&site_id=1' ) ).toEqual( {
			kind: 'refused',
			reason: 'invalid_site_id',
		} );
		expect( parseExampleRunEntry( '?example=talks-test&site_id=1&siteId=2' ) ).toEqual( {
			kind: 'refused',
			reason: 'invalid_site_id',
		} );
		expect( parseExampleRunEntry( '?example=talks-test&site_id[]=1' ) ).toEqual( {
			kind: 'refused',
			reason: 'invalid_site_id',
		} );

		expect( parseExampleRunEntry( '?example=' ) ).toEqual( {
			kind: 'refused',
			reason: 'invalid_example',
		} );
		expect( parseExampleRunEntry( '?example=talks-test&example=talks-test' ) ).toEqual( {
			kind: 'refused',
			reason: 'invalid_example',
		} );

		const badRunIds = [ '', '../x', 'a%2Fb', 'a?b', 'examples', 'intents', 'a'.repeat( 65 ) ];
		for ( const badRunId of badRunIds ) {
			expect( parseExampleRunEntry( `?example_run=${ badRunId }` ) ).toEqual( {
				kind: 'refused',
				reason: 'invalid_run_id',
			} );
		}
		expect( parseExampleRunEntry( '?example_run=run_1&example_run=run_2' ) ).toEqual( {
			kind: 'refused',
			reason: 'invalid_run_id',
		} );

		expect( parseExampleRunEntry( '?example=talks-test&example_run=run_1' ) ).toEqual( {
			kind: 'resume',
			runId: 'run_1',
		} );
		expect( parseExampleRunEntry( '?ref=home' ) ).toEqual( { kind: 'none' } );
	} );
} );
