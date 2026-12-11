import { UserResponse } from '@automattic/api-core';
import { Popover } from '@wordpress/components';
import clsx from 'clsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import UserHovercard from 'calypso/blocks/user-avatar/user-hovercard';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import * as stats from 'calypso/reader/stats';
import { getUserProfileUrl } from 'calypso/reader/user-profile/user-profile.utils';
import type { TrackPostData } from 'calypso/state/reader/analytics/types';

import './style.scss';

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

interface ReaderAuthorLinkProps {
	author: ReaderLinkAuthor;
	children?: React.ReactNode;
	className?: string;
	onClick?: () => void;
	post?: TrackPostData; // for stats only,
	siteUrl?: string; // used instead of author.URL if present
}

export interface ReaderLinkAuthor {
	ID?: number;
	URL?: string;
	avatar_URL?: string;
	display_name?: string;
	name?: string;
	login?: string;
	profile_URL?: string;
	wpcom_id?: number;
	wpcom_login?: string;
}

/**
 * A link to a author's external site for a given post.
 *
 * This component does not dictate the content of the link, only the href and click behavior.
 */
export default function ReaderAuthorLink( props: ReaderAuthorLinkProps ) {
	const { author, post, children, className, onClick } = props;
	const anchorRef = useRef< HTMLElement | null >( null );
	const [ isHovered, setIsHovered ] = useState( false );
	const [ placement, setPlacement ] = useState< HovercardPlacement >( 'bottom-start' );
	const hoverTimerRef = useRef< ReturnType< typeof setTimeout > | null >( null );

	const setAnchorRef = useCallback( ( node: HTMLElement | null ) => {
		anchorRef.current = node;
	}, [] );

	const clearHoverTimer = useCallback( () => {
		if ( hoverTimerRef.current ) {
			clearTimeout( hoverTimerRef.current );
			hoverTimerRef.current = null;
		}
	}, [] );

	useEffect( () => clearHoverTimer, [ clearHoverTimer ] );

	const handleShowHovercard = useCallback( () => {
		clearHoverTimer();
		hoverTimerRef.current = setTimeout( () => setIsHovered( true ), 200 );
	}, [ clearHoverTimer ] );

	const handleHideHovercard = useCallback( () => {
		clearHoverTimer();
		hoverTimerRef.current = setTimeout( () => setIsHovered( false ), 100 );
	}, [ clearHoverTimer ] );

	const handleCloseHovercard = useCallback( () => {
		clearHoverTimer();
		setIsHovered( false );
	}, [ clearHoverTimer ] );

	useEffect( () => {
		if ( ! isHovered ) {
			return;
		}
		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( event.key === 'Escape' ) {
				handleCloseHovercard();
			}
		};
		document.addEventListener( 'keydown', handleKeyDown );
		return () => document.removeEventListener( 'keydown', handleKeyDown );
	}, [ isHovered, handleCloseHovercard ] );

	const computePlacement = useCallback( ( loadedUser: UserResponse | null ) => {
		if ( ! anchorRef.current ) {
			return;
		}
		setPlacement( getHovercardPlacement( anchorRef.current, loadedUser ) );
	}, [] );

	const recordAuthorClick = () => {
		handleCloseHovercard();
		stats.recordAction( 'click_author' );
		stats.recordGaEvent( 'Clicked Author Link' );
		if ( post ) {
			stats.recordTrackForPost( 'calypso_reader_author_link_clicked', post );
		}
		onClick?.();
	};

	const authorLinkUrl = author.wpcom_login
		? getUserProfileUrl( author.wpcom_login )
		: ( props.siteUrl ?? author.URL );

	const authorName = author.name;
	// If the author name is blocked, don't return anything
	if ( ! authorName || isAuthorNameBlocked( authorName ) ) {
		return null;
	}

	const classes = clsx( 'reader-author-link', className );
	const hasHovercard = Boolean( author.wpcom_login || author.wpcom_id );
	const hoverProps = hasHovercard
		? {
				ref: setAnchorRef,
				onMouseEnter: handleShowHovercard,
				onMouseLeave: handleHideHovercard,
			}
		: {};

	const hovercardPopover =
		hasHovercard && isHovered && anchorRef.current ? (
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
				<UserHovercard
					user={ { ...author, display_name: author.display_name || author.name } }
					onUserLoaded={ computePlacement }
				/>
			</Popover>
		) : null;

	const trigger = authorLinkUrl ? (
		<a className={ classes } href={ authorLinkUrl } onClick={ recordAuthorClick } { ...hoverProps }>
			{ children }
		</a>
	) : (
		<span className={ classes } { ...hoverProps }>
			{ children }
		</span>
	);

	return (
		<>
			{ trigger }
			{ hovercardPopover }
		</>
	);
}
