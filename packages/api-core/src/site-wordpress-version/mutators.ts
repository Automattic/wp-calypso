import { wpcom } from '../wpcom-fetcher';
import type { WordPressPrerelease } from './types';

export async function updateWordPressPrerelease(
	siteId: number,
	data: { opted_out: boolean }
): Promise< WordPressPrerelease > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/wp-version/prerelease`,
			apiNamespace: 'wpcom/v2',
		},
		data
	);
}

export async function updateWordPressVersion(
	siteId: number,
	version: string,
	deferUntilBackupComplete?: boolean
) {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/wp-version`,
			apiNamespace: 'wpcom/v2',
		},
		{
			version,
			...( deferUntilBackupComplete && { defer_until_backup_complete: true } ),
		}
	);
}
