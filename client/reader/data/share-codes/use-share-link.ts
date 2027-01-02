import { readShareCodeQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';
import type { IAppState } from 'calypso/state/types';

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
 * The URL to share for a post: with the user's share code when the feature is on and the server
 * has issued a code; otherwise the plain URL. The server refuses codes for users who turned off
 * showing their name on shared links.
 */
export function useShareLink( post: ShareablePost ): string {
	const isActive = useSelector( isShareInviteActive );
	const wantsCode = isActive && canCarryShareCode( post );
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
