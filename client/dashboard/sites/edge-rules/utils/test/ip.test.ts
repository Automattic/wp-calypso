import { isIpInRange, parseIp } from '../ip';

describe( 'parseIp', () => {
	test.each( [
		[ '203.0.113.10', 4 ],
		[ ' 203.0.113.10 ', 4 ],
		[ '2001:db8::1', 6 ],
		[ '::1', 6 ],
		[ '2001:db8:0:0:0:0:0:1', 6 ],
		[ 'fe80::1%en0', 6 ],
		[ '::ffff:203.0.113.10', 4 ],
	] )( 'reads %s as IPv%d', ( address, version ) => {
		expect( parseIp( address )?.version ).toBe( version );
	} );

	test.each( [
		'',
		'256.0.0.1',
		'1.2.3',
		'1.2.3.4.5',
		'a.b.c.d',
		'2001:db8::1::2',
		'12345::',
		'1.2.3.4::1',
		'010.0.0.1',
		'1.2.3.04',
		'nope',
	] )( 'rejects %j', ( address ) => {
		expect( parseIp( address ) ).toBeNull();
	} );

	test( 'reads compressed and full IPv6 forms as the same address', () => {
		expect( parseIp( '2001:db8::1' ) ).toEqual(
			parseIp( '2001:0db8:0000:0000:0000:0000:0000:0001' )
		);
	} );
} );

describe( 'isIpInRange', () => {
	test.each( [
		[ '203.0.113.10', '203.0.113.10', true ],
		[ '203.0.113.10', '203.0.113.11', false ],
		[ '203.0.113.10', '203.0.113.0/24', true ],
		[ '203.0.114.10', '203.0.113.0/24', false ],
		[ '203.0.113.10', '0.0.0.0/0', true ],
		[ '2001:db8::1', '2001:db8::/48', true ],
		[ '2001:db9::1', '2001:db8::/48', false ],
		[ '::ffff:203.0.113.10', '203.0.113.0/24', true ],
		[ '203.0.113.10', '2001:db8::/48', false ],
		[ '203.0.113.10', '0.0.0.0/32', false ],
		[ '203.0.113.10', '::ffff:203.0.113.0/120', true ],
		[ '203.0.114.10', '::ffff:203.0.113.0/120', false ],
		[ '::ffff:203.0.113.10', '::ffff:203.0.113.10', true ],
	] )( '%s in %s → %s', ( address, range, expected ) => {
		expect( isIpInRange( address, range ) ).toBe( expected );
	} );

	test.each( [
		[ 'nope', '203.0.113.0/24' ],
		[ '203.0.113.10', 'nope' ],
		[ '203.0.113.10', '203.0.113.0/33' ],
		[ '203.0.113.10', '203.0.113.0/' ],
		[ '203.0.113.10', '203.0.113.0/24/1' ],
		[ '203.0.113.10', '::ffff:203.0.113.0/95' ],
		[ '203.0.113.10', '::ffff:203.0.113.0/129' ],
	] )( 'can’t tell for %s in %s', ( address, range ) => {
		expect( isIpInRange( address, range ) ).toBeNull();
	} );
} );
