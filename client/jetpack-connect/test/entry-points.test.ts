import {
	getPluginsForEntryPoint,
	isMigrationEntryPoint,
	isStandardEntryPoint,
	isUnifiedFlow,
} from '../entry-points';

describe( 'isStandardEntryPoint', () => {
	test.each( [
		[ 'jetpack_premium_analytics_onboarding', true ],
		[ 'jetpack_premium_analytics_upsell', true ],
		[ 'delete_connection_owner_notice', true ],
		[ 'a_b', true ],
		[ 'jetpack2_stats_v2', true ],
		[ 'my_jetpack_onboarding', true ],
		[ 'my_jetpack_products_backup', true ],
		[ `a_${ 'b'.repeat( 62 ) }`, true ],
		[ `a_${ 'b'.repeat( 63 ) }`, false ],
		[ 'jetpack-connector', false ],
		[ 'jetpack-onboarding', false ],
		[ 'jetpack-newsletter', false ],
		[ 'my-jetpack', false ],
		[ 'sso', false ],
		[ 'wpcom-connector', false ],
		[ 'woocommerce-core-profiler', false ],
		[ 'jetpack-x_y', false ],
		[ 'jetpack', false ],
		[ 'Jetpack_stats', false ],
		[ '2fa_notice', false ],
		[ '_jetpack_stats', false ],
		[ 'jetpack_stats_', false ],
		[ 'jetpack__stats', false ],
		[ '', false ],
		[ '[unknown]', false ],
		[ null, false ],
		[ undefined, false ],
	] )( '%o → %o', ( from, expected ) => {
		expect( isStandardEntryPoint( from ) ).toBe( expected );
	} );
} );

describe( 'isUnifiedFlow', () => {
	test.each( [
		[ 'jetpack-connector', true ],
		[ 'jetpack-onboarding', true ],
		[ 'sso', true ],
		[ 'jetpack_premium_analytics_onboarding', true ],
		[ 'delete_connection_owner_notice', true ],
		[ 'my_jetpack_onboarding', true ],
		[ 'my_jetpack_products_backup', true ],
		[ 'jetpack-connector-v2', false ],
		[ 'jetpack-onboarding-v2', false ],
		[ 'jetpack-onboarding-wizard', false ],
		[ 'my-jetpack-connection', false ],
		[ 'jetpack-newsletter', false ],
		[ 'my-jetpack', false ],
		[ 'wpcom-connector', false ],
		[ 'jetpack-x_y', false ],
		[ null, false ],
	] )( '%o → %o', ( from, expected ) => {
		expect( isUnifiedFlow( from ) ).toBe( expected );
	} );
} );

describe( 'isMigrationEntryPoint', () => {
	test.each( [
		[ 'wpcom_migration', true ],
		[ 'wpcom_migration_dashboard', true ],
		[ 'wpcom_migrationother', false ],
		[ 'wpcom-migration', false ],
	] )( '%o → %o', ( from, expected ) => {
		expect( isMigrationEntryPoint( from ) ).toBe( expected );
	} );
} );

describe( 'getPluginsForEntryPoint', () => {
	const plugins = [ 'wpcom-migration', 'automattic-for-agencies-client', 'woocommerce', 'jetpack' ];

	test.each( [ 'wpcom_migration', 'wpcom_migration_dashboard' ] )(
		'keeps the migration plugin for from=%s',
		( from ) => {
			expect( getPluginsForEntryPoint( plugins, from ) ).toEqual( plugins );
		}
	);

	test.each( [ undefined, null, 'jetpack-connector', 'jetpack_onboarding', 'wpcom-migration' ] )(
		'drops the migration plugin for from=%s',
		( from ) => {
			expect( getPluginsForEntryPoint( plugins, from ) ).toEqual( [
				'automattic-for-agencies-client',
				'woocommerce',
				'jetpack',
			] );
		}
	);
} );
