import type { SiteBlockingStatus, SiteMigrationStatus } from '../types';
import type { Site } from '@automattic/api-core';

const MIGRATION_STATUSES: SiteMigrationStatus[ 'status' ][] = [ 'pending', 'started', 'completed' ];
const MIGRATION_TYPES: SiteMigrationStatus[ 'type' ][] = [ 'difm', 'diy' ];

export function getSiteBlockingStatus( item: Site ): SiteBlockingStatus {
	if ( item.is_deleted ) {
		return 'deleted';
	}

	const { migration_status, status_v2 } = item.site_migration;
	if ( isWordPressMigration( item ) ) {
		// Goes by the same state as the lock, so the two can't disagree when the flow sticker lags.
		if ( isSiteMigrationInProgress( item ) ) {
			return status_v2 === 'pending' ? 'migration_pending' : 'migration_started';
		}
	} else if ( migration_status?.startsWith( 'migration-pending' ) ) {
		return 'migration_pending';
	} else if (
		migration_status?.startsWith( 'migration-started' ) ||
		migration_status?.startsWith( 'migration-in-progress' )
	) {
		return 'migration_started';
	}

	if ( item.options?.is_difm_lite_in_progress ) {
		return 'difm_lite_in_progress';
	}

	return null;
}

export function getSiteMigrationState( item: Site ): SiteMigrationStatus | null {
	const { migration_status } = item.site_migration;
	if ( migration_status === 'migration-in-progress' ) {
		return { status: 'started', type: 'difm' };
	}

	const [ , status, type ] = migration_status?.split( '-' ) ?? [];
	if ( ! MIGRATION_STATUSES.includes( status as SiteMigrationStatus[ 'status' ] ) ) {
		return null;
	}

	if ( ! MIGRATION_TYPES.includes( type as SiteMigrationStatus[ 'type' ] ) ) {
		return null;
	}

	if ( ! status || ! type ) {
		return null;
	}

	return {
		status: status as SiteMigrationStatus[ 'status' ],
		type: type as SiteMigrationStatus[ 'type' ],
	};
}

// A WordPress (Reprint) migration, which has its own views.
export function isWordPressMigration( item: Site ) {
	return item.site_migration.type === 'wordpress';
}

// A static site import, moving a site built elsewhere (Wix, Squarespace, …) into WordPress.
export function isStaticSiteImport( item: Site ) {
	return item.site_migration.type === 'static-import';
}

// A WordPress migration handed to our team, which has its own views too.
export function isAssistedWordPressMigration( item: Site ) {
	return item.site_migration.type === 'assisted-wordpress';
}

export function isSiteMigrationInProgress( item: Site ) {
	// A WordPress (Reprint) migration reports its own state. The others still go by their flow sticker.
	if ( isWordPressMigration( item ) || isAssistedWordPressMigration( item ) ) {
		return item.site_migration.status_v2 !== 'completed';
	}

	const { status } = getSiteMigrationState( item ) ?? {};
	if ( ! status ) {
		return false;
	}

	return [ 'pending', 'started' ].includes( status );
}

/**
 * Whether the site's pages give way to the migration overview. A static site import follows its
 * move on the site's Overview, so it keeps the site's pages while its copy is delivered.
 */
export function shouldShowMigrationOverview( item: Site ) {
	return item.site_migration.type !== 'static-import' && isSiteMigrationInProgress( item );
}
