import { UserResponse } from '@automattic/api-core';
import { Popover } from '@wordpress/components';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import UserHovercard from 'calypso/blocks/user-avatar/user-hovercard';
import type { UserAvatarInfo } from '..';

type HovercardPlacement = 'bottom-start' | 'top-start' | 'right' | 'left';

function getHovercardPlacement(
	anchor: HTMLElement,
	user: UserResponse | null
): HovercardPlacement {
	const hasPrimaryBlog = !! user?.primary_blog;
	const hasRecommendedBlogs = !! user?.recommended_blogs_count;

	let hovercardHeight = 330;
	if ( hasPrimaryBlog && hasRecommendedBlogs ) {
		hovercardHeight = 650;
	} else if ( hasPrimaryBlog ) {
		hovercardHeight = 450;
	}

	const offset = 5;
	const rect = anchor.getBoundingClientRect();
	if ( window.innerHeight - rect.bottom - offset >= hovercardHeight ) {
		return 'bottom-start';
	}
	if ( rect.top - offset >= hovercardHeight ) {
		return 'top-start';
	}
	return window.innerWidth - rect.right - offset >= rect.left - offset ? 'right' : 'left';
}

export function useUserHovercard( {
	anchorRef,
	user,
	enabled = true,
}: {
	anchorRef: RefObject< HTMLElement | null >;
	user?: UserAvatarInfo | null;
	enabled?: boolean;
} ) {
	const [ isHovered, setIsHovered ] = useState( false );
	const [ placement, setPlacement ] = useState< HovercardPlacement >( 'bottom-start' );
	const hoverTimerRef = useRef< ReturnType< typeof setTimeout > | null >( null );

	const clearHoverTimer = useCallback( () => {
		if ( hoverTimerRef.current ) {
			clearTimeout( hoverTimerRef.current );
			hoverTimerRef.current = null;
		}
	}, [] );

	useEffect( () => clearHoverTimer, [ clearHoverTimer ] );

	const handleShowHovercard = useCallback( () => {
		if ( ! enabled || ! user ) {
			return;
		}
		clearHoverTimer();
		hoverTimerRef.current = setTimeout( () => setIsHovered( true ), 200 );
	}, [ clearHoverTimer, enabled, user ] );

	const handleHideHovercard = useCallback( () => {
		clearHoverTimer();
		hoverTimerRef.current = setTimeout( () => setIsHovered( false ), 100 );
	}, [ clearHoverTimer ] );

	const handleCloseHovercard = useCallback( () => {
		clearHoverTimer();
		setIsHovered( false );
	}, [ clearHoverTimer ] );

	const userKey = user
		? `${ user.wpcom_id ?? '' }:${ user.wpcom_login ?? '' }:${ user.ID ?? '' }:${
				user.profile_URL ?? ''
			}:${ user.avatar_URL ?? '' }`
		: '';

	useEffect( () => {
		handleCloseHovercard();
	}, [ enabled, userKey, handleCloseHovercard ] );

	const isVisible = Boolean( enabled && user && isHovered );

	useEffect( () => {
		if ( ! isVisible ) {
			return;
		}
		// Run on window capture so Escape closes the hovercard before document-level
		// shortcut handlers (e.g. ReaderFullPost) close the post.
		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( event.key !== 'Escape' ) {
				return;
			}
			const target = event.target as HTMLElement | null;
			if (
				target?.isContentEditable ||
				target?.closest?.( 'input, textarea, select, [contenteditable="true"]' )
			) {
				return;
			}
			event.stopPropagation();
			handleCloseHovercard();
		};
		window.addEventListener( 'keydown', handleKeyDown, true );
		return () => window.removeEventListener( 'keydown', handleKeyDown, true );
	}, [ isVisible, handleCloseHovercard ] );

	const computePlacement = useCallback(
		( loadedUser: UserResponse | null ) => {
			if ( anchorRef.current ) {
				setPlacement( getHovercardPlacement( anchorRef.current, loadedUser ) );
			}
		},
		[ anchorRef ]
	);

	const hovercardPopover =
		isVisible && user && anchorRef.current ? (
			<Popover
				anchor={ anchorRef.current }
				variant="unstyled"
				offset={ 5 }
				placement={ placement }
				flip={ false }
				focusOnMount={ false }
				noArrow
				onMouseEnter={ clearHoverTimer }
				onMouseLeave={ handleHideHovercard }
			>
				<UserHovercard user={ user } onUserLoaded={ computePlacement } />
			</Popover>
		) : null;

	return {
		handleShowHovercard,
		handleHideHovercard,
		handleCloseHovercard,
		hovercardPopover,
	};
}
