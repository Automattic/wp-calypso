import {
	BACKUP_PLUGINS_PATH,
	siteBackupActivityLogEntriesQuery,
	siteBackupContentsQuery,
} from '@automattic/api-queries';
import { useQueries, useQuery } from '@tanstack/react-query';
import { SUCCESSFUL_BACKUP_ACTIVITIES } from '../../backups/utils';
import { getJetpackRecoverySessionErrors } from '../utils';
import type { ActivityLogEntry, Site } from '@automattic/api-core';

const DAY = 24 * 60 * 60;
const MAX_BACKUPS_TO_CHECK = 3;

const toISOString = ( time: number ) => new Date( time * 1000 ).toISOString();

/**
 * When a full backup started, or null when that is unknown or before `earliest`. Its rewind ID is
 * when it finished: restoring that also brings back a plugin update from while the backup ran, which
 * the backup does not list.
 */
const getStartTime = ( { object, rewind_id }: ActivityLogEntry, earliest: number ) => {
	const startTime = Number( object?.backup_period );
	return Number.isInteger( startTime ) && startTime >= earliest && startTime <= Number( rewind_id )
		? startTime
		: null;
};

/**
 * The start time of the newest full backup from the day before the error that has another version of
 * the broken plugin, or null when it is not certain which one that is. Reads only data that
 * WordPress.com has without reaching the site. The activity log is no help: a site that is down
 * can't send the update that broke it.
 */
export function useSuggestedRestorePoint(
	site: Site,
	{ enabled }: { enabled: boolean }
): number | null {
	const errors = getJetpackRecoverySessionErrors( site );
	const plugin = errors.length === 1 && errors[ 0 ].kind === 'plugin' ? errors[ 0 ] : null;
	// The name in the plugins folder: a folder, or a file such as `hello.php`.
	const name = plugin?.slug;
	const brokenVersion = plugin?.version;
	// WordPress sets this about once a day, so a later error can have the time of an earlier one.
	const errorTime = site.options?.jetpack_recovery_mode_status?.recovery_mode_email_last_sent ?? 0;
	const isEligible = enabled && !! name && !! brokenVersion && errorTime > 0;

	const backups = useQuery( {
		...siteBackupActivityLogEntriesQuery(
			site.ID,
			1000,
			false,
			// Restoring an older backup would lose a lot.
			toISOString( errorTime - DAY )
		),
		enabled: isEligible,
		staleTime: 0,
	} );
	const restorePoints =
		// Data from an earlier visit can miss a newer backup, so wait for new data.
		isEligible && backups.isSuccess && backups.isFetchedAfterMount
			? backups.data.filter( ( { is_rewindable } ) => is_rewindable )
			: [];
	const laterIds = [
		...new Set(
			restorePoints
				.map( ( { rewind_id } ) => Number( rewind_id ) )
				.filter( ( rewindId ) => rewindId >= errorTime )
		),
	];
	// The restore point of an event, such as a new post, lists the plugins of the last full backup,
	// but restoring it also brings back later plugin updates.
	const startTimes = [
		...new Set(
			restorePoints
				.filter(
					( { name: activity, rewind_id } ) =>
						SUCCESSFUL_BACKUP_ACTIVITIES.includes( activity ) && Number( rewind_id ) < errorTime
				)
				.map( ( entry ) => getStartTime( entry, errorTime - DAY ) )
		),
	].slice( 0, MAX_BACKUPS_TO_CHECK );
	// Stop at a backup with an unknown start: it can be the right one.
	const unknownIndex = startTimes.indexOf( null );
	const earlierIds = (
		unknownIndex === -1 ? startTimes : startTimes.slice( 0, unknownIndex )
	) as number[];
	const canCheckAllLater = laterIds.length <= MAX_BACKUPS_TO_CHECK;

	const contents = useQueries( {
		queries: ( canCheckAllLater ? [ ...earlierIds, ...laterIds ] : [] ).map( ( time ) => ( {
			...siteBackupContentsQuery( site.ID, time, BACKUP_PLUGINS_PATH ),
			// The API replies with an empty list when it can't read the backup.
			staleTime: ( query: { state: { data?: { ok?: boolean } } } ) =>
				query.state.data?.ok ? Infinity : 0,
			retry: false,
		} ) ),
	} );

	const versions = contents.map( ( { isSuccess, data } ) => {
		const entry = isSuccess && data.ok && name ? data.contents?.[ name ] : undefined;
		// A symlinked plugin is managed by WordPress.com: a restore links it to the latest version, not
		// the one in the backup.
		return entry?.extension_symlink ? undefined : entry?.extension_version;
	} );
	// If a later backup has another version, this can be a new error, and that backup the right one.
	const isRecordedError = versions
		.slice( earlierIds.length )
		.every( ( version ) => version === brokenVersion );
	// Stop at a backup with an unknown version: it can be the right one.
	const index = versions.findIndex( ( version ) => version !== brokenVersion );
	return isRecordedError && versions[ index ] ? earlierIds[ index ] : null;
}
