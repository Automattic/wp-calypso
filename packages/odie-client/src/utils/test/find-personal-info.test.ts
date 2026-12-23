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
		'I changed themes and my homepage now shows my latest posts.',
		'It broke on 2026-12-23 14:30 after updating to 6.9.1',
		'The server is 192.168.100.200',
		'See https://example.com/order/1234567890',
	] )( 'ignores other text: %s', ( text ) => {
		expect( findPersonalInfo( text ) ).toEqual( [] );
	} );
} );
