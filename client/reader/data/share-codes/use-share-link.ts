import { readShareCodeQuery, userSettingsQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';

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
		parsed.searchParams.set( 'share_code', code );
		return parsed.toString();
	} catch {
		return url;
	}
}

/**
 * The share invitation settings of the signed-in user. Unset values mean the defaults:
 * sharing shows the user's name, and the one-time notice hasn't been seen.
 */
export function useShareInviteSettings( options: { enabled?: boolean } = {} ) {
	const isLoggedIn = useSelector( isUserLoggedIn );
	// People without a blog have nothing to invite readers to.
	const hasBlog = useSelector( ( state ) => !! getPrimarySiteId( state ) );
	const isActive = config.isEnabled( 'reader/share-invite' ) && isLoggedIn && hasBlog;
	const { data, isSuccess } = useQuery( {
		...userSettingsQuery(),
		enabled: isActive && ( options.enabled ?? true ),
	} );

	return {
		// Settings cached by another screen count only while the feature is active.
		isLoaded: isActive && isSuccess,
		isSharingEnabled: data?.share_invite_enabled !== false,
		isNoticeSeen: data?.share_invite_notice_seen === true,
	};
}

/**
 * The URL to share for a post: with the user's share code when the feature is on, the user
 * shows their name on shared links, and the server has issued a code; otherwise the plain URL.
 */
export function useShareLink( post: ShareablePost, options: { enabled?: boolean } = {} ): string {
	const enabled = options.enabled ?? true;
	const { isLoaded, isSharingEnabled } = useShareInviteSettings( { enabled } );
	const wantsCode = enabled && isLoaded && isSharingEnabled && canCarryShareCode( post );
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
