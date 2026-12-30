import { Card } from '@automattic/components';
import { truncate } from '@automattic/js-utils';
import clsx from 'clsx';
import { translate } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import { compose } from 'redux';
import ReaderPostActions from 'calypso/blocks/reader-post-actions';
import CompactPostCard from 'calypso/blocks/reader-post-card/compact';
import ReaderPostEllipsisMenu from 'calypso/blocks/reader-post-options-menu/reader-post-ellipsis-menu';
import ReaderSuggestedFollowsDialog from 'calypso/blocks/reader-suggested-follows/dialog';
import { withReaderTeams } from 'calypso/components/data/with-reader-teams';
import { useFeedQuery } from 'calypso/reader/data/feed';
import DisplayTypes from 'calypso/reader/data/post/display-types';
import { useCanMarkSeen, useMarkPostAsSeen } from 'calypso/reader/data/seen-posts';
import { getCachedIsFollowingPost } from 'calypso/reader/data/site-subscriptions';
import ReaderFollowButton from 'calypso/reader/follow-button';
import { READER_DISCOVER } from 'calypso/reader/follow-sources';
import { markPostSeen } from 'calypso/reader/mark-post-seen';
import * as stats from 'calypso/reader/stats';
import { getCalypsoQueryClient } from 'calypso/state/query-client';
import { expandCard as expandCardAction } from 'calypso/state/reader-ui/card-expansions/actions';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import isReaderCardExpanded from 'calypso/state/selectors/is-reader-card-expanded';
import PostByline from './byline';
import { getFreshlyPressedOn } from './freshly-pressed-badge';
import GalleryPost from './gallery';
import { HeadlinePost } from './headline-post';
import PostPhoto from './photo';
import PostCardComments from './post-card-comments';
import StandardPost from './standard';
import { StreamPost } from './stream-post';
import './style.scss';

const noop = () => {};

// Links to the post on its own site, and the source to record for them.
const CLICKOUT_SOURCES = [
	[ '.reader-post-card__title-link', 'card_title' ],
	[ 'a.stream-post__more', 'card_read_on_site' ],
	[ 'a.stream-post__image', 'card_image' ],
];

// The parts of a feed's post that open it in the Reader when it has no address. Otherwise they're links
// to the post on its own site.
const OPEN_IN_READER_SELECTOR = '.stream-post__title, .stream-post__image, .headline-post__title';

class ReaderPostCard extends Component {
	static defaultProps = {
		onClick: noop,
		onCommentClick: noop,
		handleClick: noop,
		markAsSeen: noop,
		isSelected: false,
		showSiteName: true,
		showBylineSecondarySiteLink: true,
	};

	state = {
		isSuggestedFollowsModalOpen: false,
	};

	hasRecordedOpen = false;
	needsPageView = false;

	componentDidUpdate() {
		this.recordPageView();
	}

	openSuggestedFollowsModal = () => {
		this.setState( { isSuggestedFollowsModalOpen: true } );
	};

	onCloseSuggestedFollowModal = () => {
		this.setState( { isSuggestedFollowsModalOpen: false } );
	};

	propagateCardClick = () => {
		this.props.onClick( this.props.post );
	};

	isStreamPost = () => !! this.props.streamKey && ! this.props.compact;

	// Marks the post as read, and records it as opened once per card however often it's reread.
	recordOpen = () => {
		const { post, markAsSeen } = this.props;
		markAsSeen();

		if ( this.hasRecordedOpen ) {
			return;
		}
		this.hasRecordedOpen = true;
		stats.recordTrackForPost( 'calypso_reader_article_opened', post, {
			is_following: getCachedIsFollowingPost( getCalypsoQueryClient(), post ),
		} );
	};

	// Counts a view for the blog, as soon as the site it needs has loaded. `markPostSeen` skips repeats.
	recordPageView = () => {
		const { post, site } = this.props;
		if ( this.needsPageView && site?.ID && ! site.is_error ) {
			this.needsPageView = false;
			markPostSeen( post, site );
		}
	};

	requestPageView = () => {
		this.needsPageView = true;
		this.recordPageView();
	};

	handleExpand = () => {
		this.requestPageView();
		this.recordOpen();
	};

	// Reading to the end isn't an action on the post, so it doesn't count as opening it.
	handleReadToEnd = () => {
		this.requestPageView();
		this.props.markAsSeen();
	};

	recordClickout = ( event, suffix = '_with_modifier' ) => {
		const [ , source ] =
			CLICKOUT_SOURCES.find( ( [ selector ] ) => event.target.closest( selector ) ) ?? [];
		if ( ! source ) {
			return;
		}

		stats.recordPermalinkClickEvent( source + suffix, this.props.post, event );
		if ( this.isStreamPost() ) {
			this.recordOpen();
		}
	};

	handleCardClick = ( event ) => {
		const selection = window.getSelection && window.getSelection();

		// if the click has modifier or was not primary, ignore it
		if ( event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ) {
			this.recordClickout( event );
			return;
		}

		if ( event.target.closest( '.should-scroll' ) ) {
			setTimeout( function () {
				window.scrollTo( 0, 0 );
			}, 100 );
		}

		// declarative ignore
		if ( event.target.closest( '.ignore-click, [rel~=external]' ) ) {
			this.recordClickout( event, '' );
			return;
		}

		if ( this.isStreamPost() && ! event.target.closest( OPEN_IN_READER_SELECTOR ) ) {
			return;
		}

		// ignore clicks on inline comments
		if ( event.target.closest( '.comments__comment-list' ) ) {
			return;
		}

		// ignore clicks on anchors inside inline content
		if ( event.target.closest( 'a' ) && event.target.closest( '.reader-excerpt' ) ) {
			return;
		}

		// ignore clicks to close a dialog backdrop
		if ( event.target.closest( '.dialog__backdrop' ) ) {
			return;
		}

		// ignore clicks when highlighting text, except on the title link: Chrome on macOS selects
		// the title on right-click, and bailing here would let the link open the writer's site
		if (
			selection &&
			selection.toString() &&
			! event.target.closest( '.reader-post-card__title-link' )
		) {
			return;
		}

		// programattic ignore
		if ( ! event.defaultPrevented ) {
			// some child handled it
			event.preventDefault();
			this.propagateCardClick();
		}
	};

	render() {
		const {
			currentRoute,
			post,
			site,
			feed,
			onCommentClick,
			isSelected,
			showSiteName,
			postKey,
			isExpanded,
			expandCard,
			compact,
			teams,
			view,
		} = this.props;

		const isStreamPost = this.isStreamPost();
		const isHeadline = isStreamPost && view === 'compact';
		const standalone = ! compact && ! isStreamPost;
		const isPostPhoto = standalone && !! ( post.display_type & DisplayTypes.PHOTO_ONLY );
		const isGalleryPost = standalone && !! ( post.display_type & DisplayTypes.GALLERY );
		const isVideo = !! ( post.display_type & DisplayTypes.FEATURED_VIDEO ) && ! compact;
		const title = truncate( post.title, { length: 140, separator: /,? +/ } );
		const isDiscoverPage = this.props.isDiscoverStream || currentRoute.startsWith( '/discover' );
		const freshlyPressedOn = getFreshlyPressedOn( this.props.streamKey, post );

		const classes = clsx( 'reader-post-card', {
			'has-thumbnail': !! post.canonical_media,
			'is-photo': isPostPhoto,
			'is-gallery': isGalleryPost,
			'is-selected': isSelected,
			'is-unread': this.props.isUnread,
			'is-expanded-video': isVideo && isExpanded,
			'is-compact': compact,
			'is-stream-post': isStreamPost && ! isHeadline,
			'is-headline': isHeadline,
		} );

		/* eslint-disable wpcalypso/jsx-classname-namespace */
		const readerPostActions = (
			<ReaderPostActions
				post={ post }
				site={ site }
				visitUrl={ post.URL }
				fullPost={ false }
				onCommentClick={ onCommentClick }
				className="ignore-click"
				iconSize={ 20 }
				commentsApiDisabled={ this.props.commentsApiDisabled }
			/>
		);
		/* eslint-enable wpcalypso/jsx-classname-namespace */

		const postOptions = (
			<>
				{ isDiscoverPage && ! compact && ! isHeadline && (
					<ReaderFollowButton
						siteId={ post.site_ID ? Number( post.site_ID ) : undefined }
						siteUrl={ post.feed_URL || post.site_URL }
						feedId={ post.feed_ID ? Number( post.feed_ID ) : undefined }
						followSource={ READER_DISCOVER }
						iconSize={ 20 }
						followingLabel={ translate( 'Subscribed' ) }
						onFollowToggle={ ( isFollowing ) => {
							if ( isFollowing ) {
								this.openSuggestedFollowsModal();
							}
						} }
						railcar={ post.railcar }
					/>
				) }
				<ReaderPostEllipsisMenu
					site={ site }
					teams={ teams }
					post={ post }
					showFollow
					openSuggestedFollows={ this.openSuggestedFollowsModal }
					// Headlines have no save button.
					showSave={ isHeadline }
				/>
			</>
		);

		// Set up post byline
		const postByline = (
			<PostByline
				post={ post }
				site={ site }
				feed={ feed }
				showSiteName={ showSiteName }
				showAvatar={ ! compact }
				inline={ isStreamPost }
				postOptions={ postOptions }
				compact={ compact }
				showBylineSecondarySiteLink={ this.props.showBylineSecondarySiteLink }
				isUnread={ this.props.isUnread && ! ( compact && post.title ) } // Compact cards with a title show the dot on the title instead.
			/>
		);

		// Set up post card
		let readerPostCard;
		if ( isHeadline ) {
			readerPostCard = (
				<HeadlinePost
					post={ post }
					site={ site }
					feed={ feed }
					title={ title }
					streamKey={ this.props.streamKey }
					isUnread={ this.props.isUnread }
					options={ postOptions }
				/>
			);
		} else if ( isStreamPost ) {
			readerPostCard = (
				<StreamPost
					post={ post }
					freshlyPressedOn={ freshlyPressedOn }
					onExpand={ this.handleExpand }
					showFullPost={ view === 'full-post' }
					onReadToEnd={ this.handleReadToEnd }
					onPlay={ () => expandCard( { postKey, post, site } ) }
					isPlaying={ isExpanded }
				>
					{ readerPostActions }
				</StreamPost>
			);
		} else if ( compact ) {
			readerPostCard = (
				<CompactPostCard
					post={ post }
					title={ title }
					isExpanded={ isExpanded }
					expandCard={ expandCard }
					site={ site }
					postKey={ postKey }
					postByline={ postByline }
					freshlyPressedOn={ freshlyPressedOn }
					isUnread={ this.props.isUnread }
					onClick={ this.handleCardClick }
					options={ postOptions }
				>
					{ readerPostActions }
				</CompactPostCard>
			);
		} else if ( isPostPhoto ) {
			readerPostCard = (
				<PostPhoto
					post={ post }
					site={ site }
					title={ title }
					onClick={ this.handleCardClick }
					isExpanded={ isExpanded }
					expandCard={ expandCard }
					postKey={ postKey }
				>
					{ readerPostActions }
				</PostPhoto>
			);
		} else if ( isGalleryPost ) {
			readerPostCard = (
				<GalleryPost post={ post } title={ title } onClick={ this.handleCardClick }>
					{ readerPostActions }
				</GalleryPost>
			);
		} else {
			readerPostCard = (
				<StandardPost
					post={ post }
					title={ title }
					isExpanded={ isExpanded }
					expandCard={ expandCard }
					site={ site }
					postKey={ postKey }
				>
					{ readerPostActions }
				</StandardPost>
			);
		}

		const onClick = ! isPostPhoto ? this.handleCardClick : noop;
		return (
			<Card
				ref={ this.props.itemRef }
				className={ classes }
				onClick={ onClick }
				// A right-click also fires `auxclick`, but only opens the context menu.
				onAuxClick={ ( event ) => event.button === 1 && this.recordClickout( event ) }
				tagName="article"
			>
				{ ! compact && ! isHeadline && postByline }
				{ readerPostCard }
				{ this.props.children }
				{ isDiscoverPage && post.site_ID && (
					<ReaderSuggestedFollowsDialog
						onClose={ this.onCloseSuggestedFollowModal }
						siteId={ +post.site_ID }
						postId={ +post.ID }
						isVisible={ this.state.isSuggestedFollowsModalOpen }
						author={ feed?.blog_owner }
					/>
				) }
				{ ! isHeadline && (
					<PostCardComments
						post={ post }
						handleClick={ this.props.handleClick }
						fixedHeaderHeight={ this.props.fixedHeaderHeight }
						streamKey={ this.props.streamKey }
						preview={ isStreamPost }
						commentsApiDisabled={ this.props.commentsApiDisabled }
					/>
				) }
			</Card>
		);
	}
}

const ConnectedReaderPostCard = compose(
	withReaderTeams,
	connect(
		( state, ownProps ) => ( {
			currentRoute: getCurrentRoute( state ),
			isExpanded: isReaderCardExpanded( state, ownProps.postKey ),
		} ),
		{ expandCard: expandCardAction }
	)
)( ReaderPostCard );

export default function ReaderPostCardContainer( props ) {
	const feedId = props.postKey?.feedId ?? props.post?.feed_ID;
	const { data: fetchedFeed } = useFeedQuery( feedId );
	const feed = props.feed ?? fetchedFeed;
	const blogId = props.postKey?.blogId ?? props.post?.site_ID ?? feed?.blog_ID;
	const seenProps = { feedId, blogId, post: props.post };
	const isUnread = useCanMarkSeen( seenProps ) && ! props.post?.is_seen;
	const markAsSeen = useMarkPostAsSeen( { ...seenProps, isUnread } );

	return (
		<ConnectedReaderPostCard
			{ ...props }
			feed={ feed }
			isUnread={ isUnread }
			markAsSeen={ markAsSeen }
		/>
	);
}
