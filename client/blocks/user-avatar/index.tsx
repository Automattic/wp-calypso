import './style.scss';

import { useTranslate } from 'i18n-calypso';
import { useCallback, useRef } from 'react';
import { useUserHovercard } from 'calypso/blocks/user-avatar/user-hovercard/use-user-hovercard';
import PreloadedImage from 'calypso/components/preloaded-image';
import UserAvatarDefaultIcon from 'calypso/reader/components/icons/user-avatar-default-icon';
import { getUserProfileUrl } from 'calypso/reader/user-profile/user-profile.utils';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { getProcessedGravatarUrl } from './utils';

type UserAvatarProps = {
	user?: UserAvatarInfo | null;
	size?: number;
	hideHovercard?: boolean;
};

export interface UserAvatarInfo {
	ID?: number; // Represents user ID on source website i.e. WPCOM, Jetpack site, etc.
	avatar_URL?: string;
	display_name?: string;
	name?: string;
	description?: string;
	login?: string; // Represents username on source website i.e. WPCOM, Jetpack site, etc.
	profile_URL?: string;
	wpcom_id?: number;
	wpcom_login?: string;
}

export default function UserAvatar( { user, size = 32, hideHovercard = false }: UserAvatarProps ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const avatarRef = useRef< HTMLDivElement >( null );
	const { handleShowHovercard, handleHideHovercard, hovercardPopover } = useUserHovercard( {
		anchorRef: avatarRef,
		user,
		enabled: ! hideHovercard,
	} );
	const wpcomProfileUrl = user?.wpcom_login ? getUserProfileUrl( user?.wpcom_login ) : null; // Only navigate to profile page. Avoid navigating to any external links to keep UX consistent.
	const name = user?.display_name || user?.name || '';
	const avatarUrl = user?.avatar_URL ? getProcessedGravatarUrl( user.avatar_URL ) : null;
	const avatarImg = avatarUrl ? (
		<PreloadedImage
			className="user-avatar__image"
			src={ avatarUrl }
			alt={ name }
			width={ size }
			height={ size }
			imgStyles={ { maxWidth: size, height: size, borderRadius: '50%' } } // Override global styles. Always render avatar at the specified size.
			fallbackIcon={ <UserAvatarDefaultIcon iconSize={ size } /> }
		/>
	) : (
		<UserAvatarDefaultIcon iconSize={ size } />
	);

	const handleAvatarClick = useCallback( () => {
		dispatch( recordReaderTracksEvent( 'calypso_reader_user_avatar_clicked' ) );
	}, [ dispatch ] );

	return (
		<div
			ref={ avatarRef }
			className="user-avatar ignore-click"
			onMouseEnter={ handleShowHovercard }
			onMouseLeave={ handleHideHovercard }
			aria-label={ translate( 'User Profile: %s', { args: name } ) as string }
		>
			{ wpcomProfileUrl ? (
				<a href={ wpcomProfileUrl } onClick={ handleAvatarClick }>
					{ avatarImg }
				</a>
			) : (
				avatarImg
			) }

			{ hovercardPopover }
		</div>
	);
}
