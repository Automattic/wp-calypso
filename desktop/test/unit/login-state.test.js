const { startLoginAttempt, finishLoginAttempt } = require( '../../app/lib/login-state' );

const STATE = '0123456789abcdef0123456789abcdef';

describe( 'login state', () => {
	beforeEach( () => {
		// End any attempt left over from a previous test.
		startLoginAttempt( STATE );
		finishLoginAttempt( STATE );
	} );

	it( 'accepts the state of the pending attempt once', () => {
		expect( startLoginAttempt( STATE ) ).toBe( true );

		expect( finishLoginAttempt( STATE ) ).toBe( true );
		expect( finishLoginAttempt( STATE ) ).toBe( false );
	} );

	it( 'refuses a state when no attempt is pending', () => {
		expect( finishLoginAttempt( STATE ) ).toBe( false );
	} );

	it.each( [ undefined, null, '', 'other-state-0123456789', STATE.toUpperCase() ] )(
		'refuses a state that does not match: %o',
		( state ) => {
			startLoginAttempt( STATE );

			expect( finishLoginAttempt( state ) ).toBe( false );
			expect( finishLoginAttempt( STATE ) ).toBe( true );
		}
	);

	it( 'keeps only the latest attempt', () => {
		const latest = 'fedcba9876543210fedcba9876543210';
		startLoginAttempt( STATE );
		startLoginAttempt( latest );

		expect( finishLoginAttempt( STATE ) ).toBe( false );
		expect( finishLoginAttempt( latest ) ).toBe( true );
	} );

	it.each( [ undefined, null, '', 'short', 'has spaces in it 0123456789', 'a'.repeat( 129 ) ] )(
		'refuses to start an attempt with an invalid state: %o',
		( state ) => {
			expect( startLoginAttempt( state ) ).toBe( false );
			expect( finishLoginAttempt( state ) ).toBe( false );
		}
	);
} );
