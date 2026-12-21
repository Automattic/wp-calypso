import { getReferralDisplayStatus, getReferralStatus } from '../utils/referral-status';

const NOW = Date.UTC( 2026, 11, 11 );
const PAST = NOW / 1000 - 60;
const FUTURE = NOW / 1000 + 60;

describe( 'getReferralDisplayStatus', () => {
	test( 'shows a pending referral whose emailed link has expired as expired', () => {
		expect( getReferralDisplayStatus( { status: 'pending', link_expires_at: PAST }, NOW ) ).toBe(
			'expired'
		);
		expect( getReferralStatus( 'expired' ) ).toMatchObject( {
			status: 'Expired',
			type: 'informational',
		} );
	} );

	test( 'treats the expiry second itself as expired', () => {
		expect(
			getReferralDisplayStatus( { status: 'pending', link_expires_at: NOW / 1000 }, NOW )
		).toBe( 'expired' );
	} );

	test( 'keeps a pending referral whose link has not expired yet pending', () => {
		expect( getReferralDisplayStatus( { status: 'pending', link_expires_at: FUTURE }, NOW ) ).toBe(
			'pending'
		);
	} );

	test( 'keeps a pending referral without a known expiry pending', () => {
		expect( getReferralDisplayStatus( { status: 'pending', link_expires_at: null }, NOW ) ).toBe(
			'pending'
		);
		expect( getReferralDisplayStatus( { status: 'pending' }, NOW ) ).toBe( 'pending' );
	} );

	test.each( [ 'active', 'canceled', 'archived', 'error' ] )(
		'keeps a %s referral at its own status whatever its expiry',
		( status ) => {
			for ( const link_expires_at of [ PAST, FUTURE, null, undefined ] ) {
				expect( getReferralDisplayStatus( { status, link_expires_at }, NOW ) ).toBe( status );
			}
		}
	);
} );
