import clsx from 'clsx';
import React, { useCallback, useRef } from 'react';
import { useUserHovercard } from 'calypso/blocks/user-avatar/user-hovercard/use-user-hovercard';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import * as stats from 'calypso/reader/stats';
import { getUserProfileUrl } from 'calypso/reader/user-profile/user-profile.utils';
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
	const setAnchorRef = useCallback( ( node: HTMLElement | null ) => {
		anchorRef.current = node;
	}, [] );

	const hasHovercard = Boolean( author.wpcom_login || author.wpcom_id );
	const hovercardUser = hasHovercard
		? { ...author, display_name: author.display_name || author.name }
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

	const authorName = author.name;
	// If the author name is blocked, don't return anything
	if ( ! authorName || isAuthorNameBlocked( authorName ) ) {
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
