import { findPersonalInfo } from '../find-personal-info';

describe( 'findPersonalInfo', () => {
	it( 'finds email addresses and phone numbers once each', () => {
		expect(
			findPersonalInfo(
				'Write to jane.doe+wp@example.com or jane.doe+wp@example.com, or call +1 (555) 010-9999.'
			)
		).toEqual( [
			{ type: 'email', value: 'jane.doe+wp@example.com' },
			{ type: 'phone', value: '+1 (555) 010-9999' },
		] );
	} );

	it.each( [
		[ 'Call 555-010-9999 555-010-8888', '555-010-9999 555-010-8888' ],
		[ 'It broke 2026-12-23 555-010-9999', '555-010-9999' ],
		[ 'From 192.168.100.200 555-010-9999', '555-010-9999' ],
	] )( 'finds numbers next to others: %s', ( text, value ) => {
		expect( findPersonalInfo( text ) ).toEqual( [ { type: 'phone', value } ] );
	} );

	it( "doesn't join numbers across lines or texts", () => {
		expect( findPersonalInfo( '555-010-9999\n555-010-8888', '2 days ago' ) ).toEqual( [
			{ type: 'phone', value: '555-010-9999' },
			{ type: 'phone', value: '555-010-8888' },
		] );
	} );

	it.each( [
		'I changed themes and my homepage now shows my latest posts.',
		'It broke on 2026-12-23 14:30 after updating to 6.9.1',
		'The server is 192.168.100.200',
		'See https://example.com/order/1234567890',
	] )( 'ignores other text: %s', ( text ) => {
		expect( findPersonalInfo( text ) ).toEqual( [] );
	} );
} );
