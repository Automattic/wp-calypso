/**
 * @vitest-environment jsdom
 */

import { getConnectorFeatureCards, getSecondaryAdminFeatureCards } from '../feature-cards';

describe( 'getSecondaryAdminFeatureCards', () => {
	test( 'returns a Jetpack card when only jetpack is installed', () => {
		const cards = getSecondaryAdminFeatureCards( [ 'jetpack' ] );
		expect( cards ).toHaveLength( 1 );
		expect( cards[ 0 ].id ).toBe( 'jetpack' );
		expect( cards[ 0 ].title ).toBe( 'Jetpack' );
		expect( cards[ 0 ].description ).toContain( 'activity log' );
		// SSO is intentionally not surfaced — only the full Jetpack plugin
		// ships it, so listing it on this card alone would break the
		// uniform shape across the secondary cards.
		expect( cards[ 0 ].description ).not.toContain( 'SSO' );
	} );

	test( 'returns a Woo card with a management-voice line when only woocommerce is installed', () => {
		const cards = getSecondaryAdminFeatureCards( [ 'woocommerce' ] );
		expect( cards ).toHaveLength( 1 );
		expect( cards[ 0 ].id ).toBe( 'woo' );
		expect( cards[ 0 ].title ).toBe( 'WooCommerce' );
		expect( cards[ 0 ].description ).toContain( 'manage this store' );
	} );

	test( 'returns multiple cards when jetpack and woocommerce are installed', () => {
		const ids = getSecondaryAdminFeatureCards( [ 'woocommerce', 'jetpack' ] ).map(
			( card ) => card.id
		);
		expect( ids ).toContain( 'woo' );
		expect( ids ).toContain( 'jetpack' );
	} );

	test( 'returns a per-plugin Jetpack card when a single sub-plugin is installed', () => {
		const cards = getSecondaryAdminFeatureCards( [ 'jetpack-backup' ] );
		expect( cards ).toHaveLength( 1 );
		expect( cards[ 0 ].id ).toBe( 'jetpack-backup' );
		expect( cards[ 0 ].title ).toBe( 'Jetpack VaultPress Backup' );
		expect( cards[ 0 ].description ).toContain( 'backup status' );
	} );

	test( 'returns the "other" fallback card for empty plugin list', () => {
		const cards = getSecondaryAdminFeatureCards( [] );
		expect( cards ).toHaveLength( 1 );
		expect( cards[ 0 ].id ).toBe( 'other' );
		expect( cards[ 0 ].description ).toContain( 'WordPress.com' );
	} );

	test( 'defaults to "other" card when called with no arguments', () => {
		const cards = getSecondaryAdminFeatureCards();
		expect( cards ).toHaveLength( 1 );
		expect( cards[ 0 ].id ).toBe( 'other' );
	} );
} );

describe( 'getConnectorFeatureCards', () => {
	test( 'returns cards for known plugin slugs', () => {
		const cards = getConnectorFeatureCards( [ 'jetpack' ] );
		expect( cards ).toHaveLength( 1 );
		expect( cards[ 0 ].title ).toBe( 'Jetpack' );
	} );

	test( 'returns a fallback card for empty plugin list', () => {
		expect( getConnectorFeatureCards( [] ).map( ( card ) => card.id ) ).toEqual( [ 'other' ] );
	} );

	test( 'gives each brand its round mark', () => {
		const plugins = [
			'wpcom-migration',
			'automattic-for-agencies-client',
			'woocommerce',
			'jetpack',
		];
		expect( getConnectorFeatureCards( plugins ).map( ( card ) => card.logo ) ).toEqual( [
			'mark-wordpress.svg',
			'mark-automattic.svg',
			'mark-woo.svg',
			'mark-jetpack.svg',
		] );
		expect( getConnectorFeatureCards( [ 'jetpack-social' ] )[ 0 ].logo ).toBe( 'mark-jetpack.svg' );
		expect( getSecondaryAdminFeatureCards( [ 'woocommerce' ] )[ 0 ].logo ).toBe( 'mark-woo.svg' );
	} );

	test( 'leaves the "other" fallback card without a mark', () => {
		expect( getConnectorFeatureCards( [] )[ 0 ].logo ).toBeUndefined();
	} );
} );

describe( 'migration feature cards', () => {
	const plugins = [ 'wpcom-migration', 'automattic-for-agencies-client', 'woocommerce', 'jetpack' ];

	test( 'lists migration first, followed by every supporting family', () => {
		expect( getConnectorFeatureCards( plugins ).map( ( card ) => card.id ) ).toEqual( [
			'migration',
			'a4a',
			'woo',
			'jetpack',
		] );
	} );

	test( 'does the same for secondary-admin cards', () => {
		expect( getSecondaryAdminFeatureCards( plugins ).map( ( card ) => card.id ) ).toEqual( [
			'migration',
			'a4a',
			'woo',
			'jetpack',
		] );
	} );
} );
