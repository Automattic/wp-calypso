/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { vi } from 'vitest';
import { redirectJetpackSiteCheckoutWithoutPurchaseToken } from '../controller';

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: Object.assign( vi.fn(), { redirect: vi.fn() } ),
} ) );

describe( 'redirectJetpackSiteCheckoutWithoutPurchaseToken', () => {
	const buildContext = ( query, querystring ) => ( {
		query,
		path: `/checkout/jetpack/example.com/jetpack_backup_t1_yearly?${ querystring }`,
	} );

	beforeEach( () => {
		vi.mocked( page.redirect ).mockClear();
	} );

	it( 'continues to Jetpack checkout when the link has a purchase token', () => {
		const next = vi.fn();

		redirectJetpackSiteCheckoutWithoutPurchaseToken(
			buildContext( { purchasetoken: 'abc', unlinked: '1' }, 'purchasetoken=abc&unlinked=1' ),
			next
		);

		expect( next ).toHaveBeenCalled();
		expect( page.redirect ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'no', { unlinked: '1' }, 'unlinked=1' ],
		[ 'an empty', { purchasetoken: '', unlinked: '1' }, 'purchasetoken=&unlinked=1' ],
	] )(
		'sends a link with %s purchase token to the site checkout with its query',
		( _, query, querystring ) => {
			const next = vi.fn();

			redirectJetpackSiteCheckoutWithoutPurchaseToken( buildContext( query, querystring ), next );

			expect( page.redirect ).toHaveBeenCalledWith(
				`/checkout/example.com/jetpack_backup_t1_yearly?${ querystring }`
			);
			expect( next ).not.toHaveBeenCalled();
		}
	);
} );
