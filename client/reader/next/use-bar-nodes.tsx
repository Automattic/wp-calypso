import page from '@automattic/calypso-router';
import {
	Icon,
	chevronRight,
	external,
	page as pageIcon,
	seen,
	starEmpty,
	starFilled,
	unseen,
} from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useRef } from 'react';
import { SaveIcon, useToggleSaved } from 'calypso/blocks/reader-save-button';
import { usePostLikes } from 'calypso/components/data/post-likes';
import { safeLink } from 'calypso/lib/post-normalizer/utils';
import { usePostLikeActions } from 'calypso/reader/data/post/likes';
import { useCanSavePost } from 'calypso/reader/data/saved-posts';
import { isLikeable } from 'calypso/reader/post/capabilities';
import { recordAction, recordGaEvent } from 'calypso/reader/stats';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import type { FeedEntry, NextPost } from './use-next-posts';
import type { OmnibarNode } from '@automattic/omnibar';

const TRACK_PROPS = { context: 'next' };

interface BarOptions {
	current: NextPost | undefined;
	upcomingEntry: FeedEntry | undefined;
	isReaderView: boolean;
	/** Not given when the post has only one view. */
	onSwitchView?: () => void;
	onOpenPost: () => void;
	/** Not given when the user can't mark the post. */
	onMarkSeen: ( ( isSeen: boolean ) => void ) | null;
}

/**
 * The page's controls, for the Omnibar.
 */
export function useBarNodes( {
	current,
	upcomingEntry,
	isReaderView,
	onSwitchView,
	onOpenPost,
	onMarkSeen,
}: BarOptions ): OmnibarNode[] {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const post = current?.post;

	const canLike = post ? isLikeable( post ) : false;
	const siteId = canLike ? Number( post?.site_ID ) : null;
	const postId = canLike ? Number( post?.ID ) : null;
	const { iLike } = usePostLikes( siteId, postId );
	const { like, unlike, isLikePending, isUnlikePending } = usePostLikeActions();
	const lastLikedKey = useRef( '' );

	const canSave = useCanSavePost( post ?? {} );
	const { saved, isDisabled, toggleSaved, label: saveLabel } = useToggleSaved( post, TRACK_PROPS );

	const track = ( event: string, props: object, trackedPost = post ) =>
		dispatch( recordReaderTracksEvent( event, props, { post: trackedPost } ) );

	const nodes: OmnibarNode[] = [];
	if ( current || upcomingEntry ) {
		nodes.push( {
			id: 'reader-next-next',
			label: translate( 'Next' ),
			className: 'reader-next__next-button',
			render: () => (
				<>
					<span className="reader-next__next-label">{ translate( 'Next' ) }</span>
					<Icon icon={ chevronRight } />
				</>
			),
			disabled: ! upcomingEntry,
			onClick: () => {
				if ( ! upcomingEntry ) {
					return;
				}
				page( upcomingEntry.path );
				track(
					'calypso_reader_next_clicked',
					{ position: upcomingEntry.position },
					upcomingEntry.feedPost
				);
			},
		} );
	}
	if ( ! current || ! post ) {
		return nodes;
	}

	/** Adds a button that shows only its icon. */
	const addAction = ( node: OmnibarNode & { label: string } ) =>
		nodes.push( { className: 'reader-next__action', tooltip: node.label, ...node } );

	const href = safeLink( post.URL ?? '' );
	if ( href ) {
		addAction( {
			id: 'reader-next-open',
			label: translate( 'Open post' ),
			tooltip: translate( 'Open the post in a new tab' ),
			icon: <Icon icon={ external } />,
			href,
			target: '_blank',
			rel: 'noopener noreferrer',
			onClick: onOpenPost,
		} );
	}
	if ( onSwitchView ) {
		addAction( {
			id: 'reader-next-view',
			label: isReaderView ? translate( 'Original' ) : translate( 'Reader view' ),
			icon: <Icon icon={ pageIcon } />,
			onClick: onSwitchView,
		} );
	}
	if ( siteId && postId ) {
		addAction( {
			id: 'reader-next-like',
			label: iLike ? translate( 'Liked' ) : translate( 'Like' ),
			icon: <Icon icon={ iLike ? starFilled : starEmpty } />,
			onClick: () => {
				// Another post's like may still be saving, which doesn't concern this one.
				if ( ( isLikePending || isUnlikePending ) && lastLikedKey.current === current.key ) {
					return;
				}
				lastLikedKey.current = current.key;
				const toggleLike = iLike ? unlike : like;
				toggleLike( siteId, postId, { source: 'reader' } );
				recordAction( iLike ? 'unliked_post' : 'liked_post' );
				recordGaEvent( iLike ? 'Clicked Unlike Post' : 'Clicked Like Post' );
				track(
					iLike ? 'calypso_reader_article_unliked' : 'calypso_reader_article_liked',
					TRACK_PROPS
				);
			},
		} );
	}
	if ( canSave ) {
		addAction( {
			id: 'reader-next-save',
			label: saved ? translate( 'Saved' ) : translate( 'Save' ),
			tooltip: String( saveLabel ),
			icon: <SaveIcon saved={ saved } />,
			disabled: isDisabled,
			onClick: toggleSaved,
		} );
	}
	if ( onMarkSeen ) {
		const isSeen = Boolean( current.feedPost.is_seen );
		addAction( {
			id: 'reader-next-seen',
			label: isSeen ? translate( 'Mark as unread' ) : translate( 'Mark as read' ),
			icon: <Icon icon={ isSeen ? unseen : seen } />,
			onClick: () => {
				onMarkSeen( ! isSeen );
				track(
					isSeen ? 'calypso_reader_mark_as_unseen_clicked' : 'calypso_reader_mark_as_seen_clicked',
					TRACK_PROPS
				);
			},
		} );
	}
	return nodes;
}
