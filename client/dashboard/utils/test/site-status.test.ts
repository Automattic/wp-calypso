import {
	getSiteBlockingStatus,
	isSiteMigrationInProgress,
	shouldShowMigrationOverview,
} from '../site-status';
import type { Site } from '@automattic/api-core';

const siteWith = ( site_migration: Partial< Site[ 'site_migration' ] > ) =>
	( { site_migration } ) as Site;

describe( 'isSiteMigrationInProgress', () => {
	test( 'locks a WordPress migration by its own state, and the others by their flow sticker', () => {
		expect(
			isSiteMigrationInProgress( siteWith( { type: 'wordpress', status_v2: 'started' } ) )
		).toBe( true );
		expect(
			isSiteMigrationInProgress( siteWith( { type: 'wordpress', status_v2: 'pending' } ) )
		).toBe( true );
		// The legacy sticker can lag behind or disagree: the site's own state decides.
		expect(
			isSiteMigrationInProgress(
				siteWith( {
					type: 'wordpress',
					status_v2: 'completed',
					migration_status: 'migration-started-diy',
				} )
			)
		).toBe( false );

		// What the site is labelled as follows the lock.
		expect(
			getSiteBlockingStatus(
				siteWith( {
					type: 'wordpress',
					status_v2: 'completed',
					migration_status: 'migration-started-diy',
				} )
			)
		).toBe( null );
		expect( getSiteBlockingStatus( siteWith( { type: 'wordpress', status_v2: 'started' } ) ) ).toBe(
			'migration_started'
		);

		expect(
			isSiteMigrationInProgress( siteWith( { migration_status: 'migration-started-difm' } ) )
		).toBe( true );
		expect(
			isSiteMigrationInProgress( siteWith( { migration_status: 'migration-completed-diy' } ) )
		).toBe( false );
		expect( isSiteMigrationInProgress( siteWith( {} ) ) ).toBe( false );
	} );
} );

describe( 'shouldShowMigrationOverview', () => {
	test( 'sends a migrating site to the migration overview', () => {
		expect(
			shouldShowMigrationOverview( siteWith( { type: 'wordpress', status_v2: 'started' } ) )
		).toBe( true );
		expect(
			shouldShowMigrationOverview( siteWith( { migration_status: 'migration-started-diy' } ) )
		).toBe( true );
		expect( shouldShowMigrationOverview( siteWith( {} ) ) ).toBe( false );
	} );

	test( 'keeps a static site import on its own pages while its copy is delivered', () => {
		const delivering = siteWith( {
			type: 'static-import',
			status_v2: 'started',
			migration_status: 'migration-started-diy',
		} );

		expect( shouldShowMigrationOverview( delivering ) ).toBe( false );
		// Still a migration everywhere else, such as the Sites list's status.
		expect( isSiteMigrationInProgress( delivering ) ).toBe( true );
	} );
} );
