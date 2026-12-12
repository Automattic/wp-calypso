import page from '@automattic/calypso-router';
import { Button } from '@wordpress/components';
import {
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

const TRACK_PROPS = { context: 'next' };

interface ActionBarProps {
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
 * The page's controls, floating over the bottom of the post.
 */
export function ActionBar( {
	current,
	upcomingEntry,
	isReaderView,
	onSwitchView,
	onOpenPost,
	onMarkSeen,
}: ActionBarProps ) {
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

	const handleNext = () => {
		if ( ! upcomingEntry ) {
			return;
		}
		page( upcomingEntry.path );
		track(
			'calypso_reader_next_clicked',
			{ position: upcomingEntry.position },
			upcomingEntry.feedPost
		);
	};
	const handleLike = () => {
		// Another post's like may still be saving, which doesn't concern this one.
		if ( ( isLikePending || isUnlikePending ) && lastLikedKey.current === current?.key ) {
			return;
		}
		lastLikedKey.current = current?.key ?? '';
		const toggleLike = iLike ? unlike : like;
		toggleLike( Number( siteId ), Number( postId ), { source: 'reader' } );
		recordAction( iLike ? 'unliked_post' : 'liked_post' );
		recordGaEvent( iLike ? 'Clicked Unlike Post' : 'Clicked Like Post' );
		track( iLike ? 'calypso_reader_article_unliked' : 'calypso_reader_article_liked', TRACK_PROPS );
	};
	const isSeen = Boolean( current?.feedPost.is_seen );
	const handleMarkSeen = () => {
		onMarkSeen?.( ! isSeen );
		track(
			isSeen ? 'calypso_reader_mark_as_unseen_clicked' : 'calypso_reader_mark_as_seen_clicked',
			TRACK_PROPS
		);
	};

	if ( ! current && ! upcomingEntry ) {
		return null;
	}

	const href = safeLink( post?.URL ?? '' );
	return (
		<div className="reader-next__bar" role="group" aria-label={ translate( 'Post actions' ) }>
			{ siteId && postId ? (
				<Button
					__next40pxDefaultSize
					icon={ iLike ? starFilled : starEmpty }
					label={ iLike ? translate( 'Liked' ) : translate( 'Like' ) }
					tooltipPosition="top"
					onClick={ handleLike }
				/>
			) : null }
			{ post && canSave && (
				<Button
					__next40pxDefaultSize
					icon={ <SaveIcon saved={ saved } /> }
					label={ String( saveLabel ) }
					tooltipPosition="top"
					disabled={ isDisabled }
					accessibleWhenDisabled
					onClick={ toggleSaved }
				/>
			) }
			{ onMarkSeen && (
				<Button
					__next40pxDefaultSize
					icon={ isSeen ? unseen : seen }
					label={ isSeen ? translate( 'Mark as unread' ) : translate( 'Mark as read' ) }
					tooltipPosition="top"
					onClick={ handleMarkSeen }
				/>
			) }
			{ onSwitchView && (
				<Button
					__next40pxDefaultSize
					icon={ pageIcon }
					label={ isReaderView ? translate( 'Original' ) : translate( 'Reader view' ) }
					tooltipPosition="top"
					onClick={ onSwitchView }
				/>
			) }
			{ href && (
				<Button
					__next40pxDefaultSize
					icon={ external }
					label={ translate( 'Open post' ) }
					tooltipPosition="top"
					href={ href }
					target="_blank"
					rel="noopener noreferrer"
					onClick={ onOpenPost }
				/>
			) }
			<Button
				__next40pxDefaultSize
				className="reader-next__next-button"
				variant="primary"
				icon={ chevronRight }
				iconPosition="right"
				disabled={ ! upcomingEntry }
				accessibleWhenDisabled
				onClick={ handleNext }
			>
				{ translate( 'Next' ) }
			</Button>
		</div>
	);
}
