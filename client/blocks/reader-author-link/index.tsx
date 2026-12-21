import clsx from 'clsx';
import React, { useCallback, useRef } from 'react';
import { useUserHovercard } from 'calypso/blocks/user-avatar/user-hovercard/use-user-hovercard';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import * as stats from 'calypso/reader/stats';
import { getUserProfileUrl } from 'calypso/reader/user-profile/user-profile.utils';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { TrackPostData } from 'calypso/state/reader/analytics/types';

import './style.scss';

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
	display_name?: string;
	name?: string;
	login?: string;
	wpcom_id?: number;
	wpcom_login?: string;
}

/**
 * Renders a post author's link (or span when no URL is available) and, for
 * logged-in viewers hovering a WordPress.com author, the Reader user hovercard.
 *
 * This component does not dictate the content of the link.
 */
export default function ReaderAuthorLink( props: ReaderAuthorLinkProps ) {
	const { author, post, children, className, onClick } = props;
	const isLoggedIn = useSelector( isUserLoggedIn );
	const anchorRef = useRef< HTMLElement | null >( null );
	const setAnchorRef = useCallback( ( node: HTMLElement | null ) => {
		anchorRef.current = node;
	}, [] );

	const authorName = author.name;
	const isBlocked = ! authorName || isAuthorNameBlocked( authorName );
	const hasHovercard = Boolean(
		isLoggedIn && ! isBlocked && ( author.wpcom_login || author.wpcom_id )
	);
	const hovercardUser = hasHovercard
		? {
				wpcom_id: author.wpcom_id,
				wpcom_login: author.wpcom_login,
				display_name: author.display_name || author.name,
			}
		: null;
	const { handleShowHovercard, handleHideHovercard, handleCloseHovercard, hovercardPopover } =
		useUserHovercard( {
			anchorRef,
			user: hovercardUser,
			enabled: hasHovercard,
		} );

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

	// If the author name is blocked, don't return anything
	if ( isBlocked ) {
		return null;
	}

	const classes = clsx( 'reader-author-link', className );
	const hoverProps = hasHovercard
		? {
				ref: setAnchorRef,
				onMouseEnter: handleShowHovercard,
				onMouseLeave: handleHideHovercard,
			}
		: {};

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
