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

const getUniqueRewindIds = ( entries: ActivityLogEntry[] ) => [
	...new Set( entries.map( ( { rewind_id } ) => rewind_id ) ),
];

/**
 * The rewind ID of the newest full backup from the day before the error that has another version of
 * the broken plugin, or null when it is not certain which one that is. Reads only data that
 * WordPress.com has without reaching the site. The activity log is no help: a site that is down
 * can't send the update that broke it.
 */
export function useSuggestedRestorePoint(
	site: Site,
	{ enabled }: { enabled: boolean }
): string | null {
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
			? backups.data.filter(
					( { is_rewindable, rewind_id } ) =>
						// The API ignores fractions of a second.
						is_rewindable && Number( rewind_id ) >= errorTime - DAY
				)
			: [];
	const laterIds = getUniqueRewindIds(
		restorePoints.filter( ( { rewind_id } ) => Number( rewind_id ) >= errorTime )
	);
	// The restore point of an event, such as a new post, lists the plugins of the last full backup,
	// but restoring it also brings back later plugin updates.
	const earlierIds = getUniqueRewindIds(
		restorePoints.filter(
			( { name: activity, rewind_id } ) =>
				SUCCESSFUL_BACKUP_ACTIVITIES.includes( activity ) && Number( rewind_id ) < errorTime
		)
	).slice( 0, MAX_BACKUPS_TO_CHECK );
	const canCheckAllLater = laterIds.length <= MAX_BACKUPS_TO_CHECK;

	const contents = useQueries( {
		queries: ( canCheckAllLater ? [ ...earlierIds, ...laterIds ] : [] ).map( ( rewindId ) => ( {
			...siteBackupContentsQuery( site.ID, Number( rewindId ), BACKUP_PLUGINS_PATH ),
			// The API replies with an empty list when it can't read the backup.
			staleTime: ( query: { state: { data?: { ok?: boolean } } } ) =>
				query.state.data?.ok ? Infinity : 0,
			retry: false,
		} ) ),
	} );

	const versions = contents.map( ( { isSuccess, data } ) =>
		isSuccess && data.ok && name ? data.contents?.[ name ]?.extension_version : undefined
	);
	// If a later backup has another version, this can be a new error, and that backup the right one.
	const isRecordedError = versions
		.slice( earlierIds.length )
		.every( ( version ) => version === brokenVersion );
	// Stop at a backup with an unknown version: it can be the right one.
	const index = versions.findIndex( ( version ) => version !== brokenVersion );
	return isRecordedError && versions[ index ] ? earlierIds[ index ] : null;
}
