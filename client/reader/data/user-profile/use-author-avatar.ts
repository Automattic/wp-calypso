import { userQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { UserAvatarInfo } from 'calypso/blocks/user-avatar';

export function useAuthorAvatar( author?: UserAvatarInfo ) {
	const isLoggedIn = useSelector( isUserLoggedIn );
	const query = userQuery( author?.wpcom_login, author?.wpcom_id );
	const { data: avatar } = useQuery( {
		...query,
		enabled: isLoggedIn && ! author?.avatar_URL && query.enabled,
		select: ( profile ) => profile.avatar_URL,
		retry: false,
	} );

	return author?.avatar_URL || avatar;
}
