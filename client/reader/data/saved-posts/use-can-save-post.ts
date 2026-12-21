import { isEnabled } from '@automattic/calypso-config';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { canSavePost } from './saved-key-for-post';
import type { Post } from 'calypso/reader/data/post';

/**
 * Whether to show a Save button for the post: saved posts are on, the user is
 * logged in, and the post has the IDs the saved posts API needs.
 */
export function useCanSavePost( post: Post ): boolean {
	const isLoggedIn = useSelector( isUserLoggedIn );
	return isEnabled( 'reader/saved-posts' ) && isLoggedIn && canSavePost( post );
}
