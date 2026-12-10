/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import { getPurchaseURLCallback } from '../get-purchase-url-callback';

vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( { default: vi.fn() } ) );

describe( 'getPurchaseURLCallback', () => {
	let args;
	let product;

	beforeEach( () => {
		args = {};
		product = {
			productSlug: 'jetpack_backup_t1_yearly',
		};
	} );

	it( "Doesn't adds lang query param if not specified", () => {
		const urlCallback = getPurchaseURLCallback( '', args );
		expect( urlCallback( product ) ).toEqual(
			'https://wordpress.com/checkout/jetpack/jetpack_backup_t1_yearly'
		);
	} );

	it( 'Adds lang query param if specified', () => {
		const urlCallback = getPurchaseURLCallback( '', args, 'fr' );
		expect( urlCallback( product ) ).toEqual(
			'https://wordpress.com/checkout/jetpack/jetpack_backup_t1_yearly?lang=fr'
		);
	} );

	describe( 'in Jetpack Cloud with an unlinked site', () => {
		beforeEach( () => {
			vi.mocked( isJetpackCloud ).mockReturnValue( true );
		} );

		afterEach( () => {
			vi.mocked( isJetpackCloud ).mockReset();
		} );

		it( 'links to the site checkout without a purchase token', () => {
			const urlCallback = getPurchaseURLCallback( 'example.com', {
				unlinked: '1',
				site: 'example.com',
				purchaseNonce: 'abc',
			} );

			expect( new URL( urlCallback( product ) ).pathname ).toBe(
				'/checkout/example.com/jetpack_backup_t1_yearly'
			);
		} );

		it( 'links to the Jetpack checkout for the site with a purchase token', () => {
			const urlCallback = getPurchaseURLCallback( 'example.com', {
				unlinked: '1',
				site: 'example.com',
				purchasetoken: 'abc',
			} );

			expect( new URL( urlCallback( product ) ).pathname ).toBe(
				'/checkout/jetpack/example.com/jetpack_backup_t1_yearly'
			);
		} );
	} );
} );
