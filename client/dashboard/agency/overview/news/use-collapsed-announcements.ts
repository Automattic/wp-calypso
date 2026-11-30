import {
	rawUserPreferencesQuery,
	userPreferenceMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UserPreferences } from '@automattic/api-core';

export const COLLAPSED_ANNOUNCEMENTS_PREFERENCE = 'a4a-collapsed-announcements';

const NO_IDS: string[] = [];

/**
 * The announcements the user closed, saved in their preferences so the item that
 * opens by default stays closed on later visits. `isLoading` is true until the
 * preference is known, so that item doesn't open and then snap shut.
 */
export function useCollapsedAnnouncements( announcementIds: string[] ) {
	const queryClient = useQueryClient();
	const {
		data: collapsedIds = NO_IDS,
		isPending,
		isSuccess,
	} = useQuery( userPreferenceQuery( COLLAPSED_ANNOUNCEMENTS_PREFERENCE ) );
	const { mutate: save } = useMutation(
		userPreferenceMutation( COLLAPSED_ANNOUNCEMENTS_PREFERENCE )
	);

	const collapse = ( id: string ) => {
		// Without the saved list, saving would replace it with this one item.
		if ( ! isSuccess || collapsedIds.includes( id ) ) {
			return;
		}
		// Announcements the server no longer sends are dropped, so the list stays short.
		const next = [ ...collapsedIds.filter( ( item ) => announcementIds.includes( item ) ), id ];
		// Write through the host app's query client: the mutation's own cache
		// update targets the MSD singleton, which the classic app doesn't read.
		queryClient.setQueryData< UserPreferences >(
			rawUserPreferencesQuery().queryKey,
			( previous ) => previous && { ...previous, [ COLLAPSED_ANNOUNCEMENTS_PREFERENCE ]: next }
		);
		save( next );
	};

	return { collapsedIds, isLoading: isPending, collapse };
}
