import { readShareCodeQuery, userSettingsQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector, useStore } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';
import type { UserSettings } from '@automattic/api-core';
import type { IAppState } from 'calypso/state/types';

// The key lets every share menu see a change that is still saving, and the scope saves quick
// changes one at a time, so the last choice wins.
export const shareInviteWriteOptions = {
	mutationKey: [ 'me', 'settings', 'share-invite' ],
	scope: { id: 'me-share-invite' },
};

interface ShareablePost {
	URL: string;
	ID?: number;
	site_ID?: number;
	is_external?: boolean;
	site_is_private?: boolean;
}

/**
 * Only public posts on WordPress.com sites can carry a share code. The server checks again
 * and refuses anything else, which leaves the plain link.
 */
function canCarryShareCode( post: ShareablePost ): boolean {
	return !! post.site_ID && !! post.ID && ! post.is_external && ! post.site_is_private;
}

function addShareCode( url: string, code: string ): string {
	try {
		const parsed = new URL( url );
		// Short for "shared by". WordPress.com reads this name on the blog that the link opens.
		parsed.searchParams.set( 'sb', code );
		return parsed.toString();
	} catch {
		return url;
	}
}

function isShareInviteActive( state: IAppState ): boolean {
	return (
		config.isEnabled( 'reader/share-invite' ) &&
		isUserLoggedIn( state ) &&
		// People without a blog have nothing to invite readers to.
		!! getPrimarySiteId( state )
	);
}

/**
 * Returns a function that loads the share invitation setting before the share menu opens, if it
 * isn't cached yet.
 */
export function usePrefetchShareInviteSettings(): () => void {
	const queryClient = useQueryClient();
	const store = useStore();
	return () => {
		// Checked here rather than with useSelector, because every post and comment has a button.
		if ( ! isShareInviteActive( store.getState() ) ) {
			return;
		}
		const query = userSettingsQuery();
		// A failed query is always stale, so prefetching it would repeat the request on every hover.
		if ( queryClient.getQueryState( query.queryKey )?.status === 'error' ) {
			return;
		}
		// The menu refreshes a cached setting when it opens, so any age will do here.
		queryClient.prefetchQuery( { ...query, staleTime: Infinity } );
	};
}

/**
 * The share invitation setting of the signed-in user. Unset means the default: sharing shows the
 * user's name.
 */
export function useShareInviteSettings( options: { enabled?: boolean } = {} ) {
	const isActive = useSelector( isShareInviteActive );
	const { data, isSuccess, isLoading } = useQuery( {
		...userSettingsQuery(),
		enabled: isActive && ( options.enabled ?? true ),
	} );

	// Read from the unsaved change rather than written to the cache, where a refetch of the old
	// setting would undo it.
	const pendingChange = useMutationState( {
		filters: { mutationKey: shareInviteWriteOptions.mutationKey, status: 'pending' },
		select: ( mutation ) =>
			( mutation.state.variables as Partial< UserSettings > ).share_invite_enabled,
	} ).at( -1 );

	return {
		// Settings cached by another screen count only while the feature is active.
		isLoaded: isActive && isSuccess,
		isLoading: isActive && isLoading,
		isSharingEnabled: ( pendingChange ?? data?.share_invite_enabled ) !== false,
		isSaving: pendingChange !== undefined,
	};
}

/**
 * The URL to share for a post: with the user's share code when the feature is on, the user
 * shows their name on shared links, and the server has issued a code; otherwise the plain URL.
 */
export function useShareLink( post: ShareablePost, options: { enabled?: boolean } = {} ): string {
	const enabled = options.enabled ?? true;
	const { isLoaded, isSharingEnabled, isSaving } = useShareInviteSettings( { enabled } );
	// The server refuses codes until turning sharing on is saved.
	const wantsCode =
		enabled && isLoaded && isSharingEnabled && ! isSaving && canCarryShareCode( post );
	const {
		data: code,
		isSuccess,
		isFetchedAfterMount,
	} = useQuery( {
		...readShareCodeQuery( post.site_ID, post.ID ),
		enabled: wantsCode,
	} );

	// Only a code the server confirmed for this opening: an older one may have been revoked, and
	// a refused request keeps the previous data.
	const isConfirmed = isSuccess && isFetchedAfterMount;
	return wantsCode && code && isConfirmed ? addShareCode( post.URL, code ) : post.URL;
}
