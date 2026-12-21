/**
 * @vitest-environment jsdom
 */
import getCurrentAgencyTier from '../../../tiers/get-current-agency-tier';
import { getEarningCall } from '../index';

describe( 'getEarningCall', () => {
	test.each( [
		[ 'emerging-partner', 'Plan your way to Agency Partner', '$1,200' ],
		[ 'agency-partner', 'Plan your way to Pro Agency Partner', '$5,000' ],
	] as const )( 'points %s at the next tier’s entry point', ( tierId, title, target ) => {
		const call = getEarningCall( getCurrentAgencyTier( tierId ), 0 );

		expect( call.title ).toBe( title );
		expect( call.pitch ).toContain( target );
	} );

	test( 'says how far there is to go', () => {
		const call = getEarningCall( getCurrentAgencyTier( 'emerging-partner' ), 635 );

		expect( call.heldNote?.note ).toContain( '$565 from Agency Partner' );
	} );

	test( 'offers the plain free call at the top tier', () => {
		expect( getEarningCall( getCurrentAgencyTier( 'premier-partner' ), 0 ) ).toEqual( {
			title: 'Book your free call',
		} );
	} );
} );
