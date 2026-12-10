import { vi } from 'vitest';
import { claimHelpCenterWindow, getSupportDocLink } from '../utils';

describe( 'getSupportDocLink', () => {
	it.each( [
		'https://wordpress.com/support/domains/',
		'https://wordpress.com/es/support/domains/',
		'https://en.support.wordpress.com/portfolios/',
	] )( 'keeps the support doc %s', ( link ) => {
		expect( getSupportDocLink( link ) ).toBe( link );
	} );

	it.each( [
		[ 'another site', 'https://example.com/support/domains/' ],
		[ 'a lookalike host', 'https://wordpress.com.example.com/support/domains/' ],
		[ 'another WordPress.com page', 'https://wordpress.com/me/security' ],
		[ 'an insecure link', 'http://wordpress.com/support/domains/' ],
		[ 'a script', 'javascript:alert(1)' ],
		[ 'no link', undefined ],
	] )( 'drops %s', ( _, link ) => {
		expect( getSupportDocLink( link ) ).toBeUndefined();
	} );
} );

describe( 'claimHelpCenterWindow', () => {
	it( 'tells the older window, and only that one, that a newer one opened', async () => {
		const olderSuperseded = vi.fn();
		const newerSuperseded = vi.fn();

		const releaseOlder = claimHelpCenterWindow( olderSuperseded );
		const releaseNewer = claimHelpCenterWindow( newerSuperseded );

		await vi.waitFor( () => expect( olderSuperseded ).toHaveBeenCalledTimes( 1 ) );
		expect( newerSuperseded ).not.toHaveBeenCalled();

		releaseOlder();
		releaseNewer();
	} );
} );
