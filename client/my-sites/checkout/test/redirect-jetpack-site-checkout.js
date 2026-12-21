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
	const buildContext = (
		query,
		querystring,
		prefix = '/checkout/jetpack',
		productSlug = 'jetpack_backup_t1_yearly'
	) => ( {
		query,
		querystring,
		params: { siteSlug: 'example.com', productSlug },
		path: `${ prefix }/example.com/${ productSlug }${ querystring ? '?' : '' }${ querystring }`,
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

	it( 'sends a link with a differently cased path to the site checkout', () => {
		const next = vi.fn();

		redirectJetpackSiteCheckoutWithoutPurchaseToken(
			buildContext( { unlinked: '1' }, 'unlinked=1', '/checkout/Jetpack' ),
			next
		);

		expect( page.redirect ).toHaveBeenCalledWith(
			'/checkout/example.com/jetpack_backup_t1_yearly?unlinked=1'
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'keeps the product slug encoded, as the router passes it decoded', () => {
		const next = vi.fn();

		redirectJetpackSiteCheckoutWithoutPurchaseToken(
			buildContext( { unlinked: '1' }, 'unlinked=1', '/checkout/jetpack', 'jetpack_backup%t1' ),
			next
		);

		expect( page.redirect ).toHaveBeenCalledWith(
			'/checkout/example.com/jetpack_backup%25t1?unlinked=1'
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'sends a link without a query string to the site checkout without a trailing question mark', () => {
		const next = vi.fn();

		redirectJetpackSiteCheckoutWithoutPurchaseToken( buildContext( {}, '' ), next );

		expect( page.redirect ).toHaveBeenCalledWith(
			'/checkout/example.com/jetpack_backup_t1_yearly'
		);
		expect( next ).not.toHaveBeenCalled();
	} );
} );
