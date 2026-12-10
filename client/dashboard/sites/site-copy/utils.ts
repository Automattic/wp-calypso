import {
	queryClient,
	rawUserPreferencesQuery,
	siteCopyInitializationQuery,
} from '@automattic/api-queries';
import type { Site, UserPreferences } from '@automattic/api-core';

const WEEK_IN_MS = 7 * 24 * 60 * 60 * 1000;

export function siteCopyCompletedNoticeDismissedPreference( site: Site ) {
	return `site-copy-completed-notice-dismissed-${ site.ID }` as const;
}

/**
 * Whether the copy completed notice may show for the site, which is when its copy is worth fetching.
 * A copy ends with the site on Atomic, and sites copied before the Overview had the notice are too old
 * to get it now. A site is only ever copied into once, so a dismissal ends the requests for good.
 */
export function mayShowSiteCopyCompletedNotice( site: Site, isDismissed: boolean ) {
	const createdAt = site.options?.created_at;
	if ( isDismissed || ! site.is_wpcom_atomic || ! createdAt ) {
		return false;
	}
	return Date.now() - new Date( createdAt ).getTime() < WEEK_IN_MS;
}

/**
 * Settles the copy completed notice's data before the Overview paints, so the notice doesn't pop in.
 */
export async function ensureSiteCopyCompletedNoticeData( site: Site ) {
	const preferences: UserPreferences =
		await queryClient.ensureQueryData( rawUserPreferencesQuery() );
	const isDismissed = Boolean( preferences[ siteCopyCompletedNoticeDismissedPreference( site ) ] );
	if ( ! mayShowSiteCopyCompletedNotice( site, isDismissed ) ) {
		return;
	}
	await queryClient.ensureQueryData( siteCopyInitializationQuery( site.ID ) ).catch( () => {
		// Without the copy's state, the notice stays hidden.
	} );
}
