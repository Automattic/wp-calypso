import { Button, Gridicon, SegmentedControl } from '@automattic/components';
import { pickBy } from '@automattic/js-utils';
import { SelectControl } from '@wordpress/components';
import { Icon, published } from '@wordpress/icons';
import clsx from 'clsx';
import { translate } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component, createRef } from 'react';
import ConversationFollowButton from 'calypso/blocks/conversation-follow-button';
import { NUMBER_OF_COMMENTS_PER_FETCH } from 'calypso/reader/comments/constants';
import ReaderFollowConversationIcon from 'calypso/reader/components/icons/follow-conversation-icon';
import { isConversationFollowable } from 'calypso/reader/post/capabilities';
import { recordAction, recordGaEvent, recordTrackForPost } from 'calypso/reader/stats';
import CommentCount from './comment-count';
import { CommentEditorContext } from './comment-editor-context';
import { getCommentPreviewText } from './comment-preview';
import PostCommentFormRoot from './form-root';
import PostComment from './post-comment';

import './post-comment-list.scss';

/**
 * PostCommentList displays a list of comments for a post.
 * It has the capability of either starting from the latest comment for a post,
 * or it may begin from any commentId within the post by specifying a commentId.
 *
 * Depending on where the list starts, there is slightly different behavior:
 * 1. from the last comments:
 *    this is the simplest case. Initially onMount we request the latest comments
 *    and only display a subset of them.  When the user clicks "Show More" we load more comments
 *
 * 2. from a specific commentId:
 *    this is activated by specifying the commentId prop. onMount we request the specific comment and then
 *    also a page before it / a page after it.  Then we scroll down to the specific comment.
 *    This also activates a "Show More" button at the end of the comment list instead of just at the top
 *
 */

class PostCommentList extends Component {
	static contextType = CommentEditorContext;

	static propTypes = {
		post: PropTypes.shape( {
			ID: PropTypes.number.isRequired,
			site_ID: PropTypes.number.isRequired,
		} ).isRequired,
		pageSize: PropTypes.number,
		initialSize: PropTypes.number,
		showCommentCount: PropTypes.bool,
		startingCommentId: PropTypes.number,
		commentCount: PropTypes.number,
		maxDepth: PropTypes.number,
		showNestingReplyArrow: PropTypes.bool,
		showConversationFollowButton: PropTypes.bool,
		commentsFilter: PropTypes.string,
		followSource: PropTypes.string,
		fixedHeaderHeight: PropTypes.number,
		streamKey: PropTypes.string,

		// To show only the most recent comment by default, and allow expanding to see the longer
		// list.
		expandableView: PropTypes.bool,
		preview: PropTypes.bool,
		openPostPageAtComments: PropTypes.func,

		// To display comments with a different status but not fetch them
		// e.g. Reader full post view showing unapproved comments made to a moderated site
		commentsFilterDisplay: PropTypes.string,

		// connect()ed props:
		commentsTree: PropTypes.object,
		fetchEarlierComments: PropTypes.func.isRequired,
		fetchLaterComments: PropTypes.func.isRequired,
		latestCommentId: PropTypes.number,
		loadedComments: PropTypes.array,
		isInitialCommentLoading: PropTypes.bool,
		shouldHighlightNew: PropTypes.bool,
		highlightedCommentIds: PropTypes.arrayOf( PropTypes.number ),
		collapsibleThreads: PropTypes.bool,
		sortOrder: PropTypes.oneOf( [ 'newest', 'oldest' ] ),
		setSortOrder: PropTypes.func,
		isOldestFirst: PropTypes.bool,
	};

	static defaultProps = {
		shouldHighlightNew: false,
		pageSize: NUMBER_OF_COMMENTS_PER_FETCH,
		initialSize: NUMBER_OF_COMMENTS_PER_FETCH,
		showCommentCount: true,
		maxDepth: Infinity,
		showNestingReplyArrow: false,
		showConversationFollowButton: false,
		expandableView: false,
	};

	constructor( props ) {
		super( props );
		this.listRef = createRef();
	}

	state = {
		amountOfCommentsToTake: this.props.initialSize,
		commentText: '',
		showExpandWhenOnlyComments: false,
	};

	onSortOrderChange = ( sortOrder ) => {
		this.props.setSortOrder( sortOrder );
		this.props.recordReaderTracksEvent(
			'calypso_reader_comments_sort_change',
			{ sort_order: sortOrder },
			{ post: this.props.post }
		);
	};

	shouldFetchInitialComment = () => {
		const { startingCommentId, initialComment } = this.props;
		return !! ( startingCommentId && ! initialComment );
	};

	shouldFetchInitialPages = () => {
		const { startingCommentId, commentsTree } = this.props;

		return (
			startingCommentId &&
			commentsTree[ startingCommentId ] &&
			this.props.commentsTree[ startingCommentId ] &&
			! this.alreadyLoadedInitialSet
		);
	};

	initialFetches = () => {
		if ( this.props.isInitialCommentLoading ) {
			return;
		}

		if ( this.shouldFetchInitialComment() ) {
			// there is an edgecase the initialComment can change while on the same post
			// in this case we can't just load the exact comment in question because
			// we could create a gap in the list.
			if ( this.props.commentsTree ) {
				this.loadInitialPages();
			}
		} else if ( this.shouldFetchInitialPages() ) {
			this.loadInitialPages();
			this.alreadyLoadedInitialSet = true;
		}
	};

	// A fresh first page already holds the newest comments, so later ones are missing only when
	// the caller knows of a newer comment than a cached thread has.
	loadInitialPages = () => {
		const { commentsFetchingStatus, latestCommentId, loadedComments } = this.props;
		if ( commentsFetchingStatus.haveEarlierCommentsToFetch ) {
			this.loadMoreCommentsHandler( 'before' );
		} else {
			this.setState( ( { amountOfCommentsToTake } ) => ( {
				amountOfCommentsToTake: amountOfCommentsToTake + this.props.pageSize,
			} ) );
		}
		// Once per comment, since one that never loads (held for moderation, deleted) would refetch on every update.
		if (
			latestCommentId &&
			! this.props.isOldestFirst &&
			commentsFetchingStatus.hasReceivedBefore &&
			! loadedComments?.some( ( comment ) => comment.ID === latestCommentId ) &&
			this.requestedLatestCommentId !== latestCommentId
		) {
			this.requestedLatestCommentId = latestCommentId;
			this.props.fetchLaterComments();
		}
	};

	componentDidMount() {
		this.initialFetches();
		this.scrollWhenDOMReady();
		this.resetActiveReplyComment();
		this.checkForClampedComments();
	}

	componentDidUpdate( prevProps, prevState ) {
		// If only the state is changing, do nothing. (Avoids setState loops.)
		if ( prevState !== this.state && prevProps === this.props ) {
			return;
		}
		// Only re-run initialFetches when one of its inputs changes; running it on
		// every update can re-enter componentDidUpdate via setState and exceed the
		// maximum update depth.
		if (
			prevProps.isInitialCommentLoading !== this.props.isInitialCommentLoading ||
			prevProps.startingCommentId !== this.props.startingCommentId ||
			prevProps.initialComment !== this.props.initialComment ||
			prevProps.commentsTree !== this.props.commentsTree
		) {
			this.initialFetches();
		}
		if (
			prevProps.siteId !== this.props.siteId ||
			prevProps.postId !== this.props.postId ||
			prevProps.startingCommentId !== this.props.startingCommentId
		) {
			this.hasScrolledToComment = false;
			this.scrollWhenDOMReady();
		}

		if (
			// The view is not expanded and has just been collapsed or the amount of comments have changed.
			// Note more safety conditions are contained generally in checkForClampedComments.
			! this.props.isExpanded &&
			( prevProps.isExpanded ||
				Object.keys( prevProps.commentsTree ).length !==
					Object.keys( this.props.commentsTree ).length )
		) {
			this.checkForClampedComments();
		}
	}

	checkForClampedComments = () => {
		if (
			// This check isnt necessary if we arent in expandableView or are expanded.
			! this.props.expandableView ||
			this.props.preview ||
			this.props.isExpanded ||
			// Bail early if there is no listRef to query.
			! this.listRef.current ||
			// Bail early if this state is already flagged, avoids setState loops in methods like
			// componentDidUpdate.
			this.state.showExpandWhenOnlyComments
		) {
			return;
		}

		// Query selector ALL since we might be showing the readers reply as well.
		const commentContentEles = this.listRef.current.querySelectorAll(
			'.comments__comment-content'
		);
		let isClampedComment = false;

		// Check if either the comment or reply that might be shown are line clamped.
		commentContentEles.forEach( ( comment ) => {
			if ( comment.scrollHeight > comment.clientHeight ) {
				isClampedComment = true;
			}
		} );

		// There is no need to set false, as it already is false if this is running.
		if ( isClampedComment ) {
			this.setState( { showExpandWhenOnlyComments: true } );
		}
	};

	commentIsOnDOM = ( commentId ) => !! window.document.getElementById( `comment-${ commentId }` );

	scrollWhenDOMReady = () => {
		const { startingCommentId, highlightedCommentIds } = this.props;
		if ( startingCommentId && ! this.hasScrolledToComment ) {
			const isReady = highlightedCommentIds?.length
				? highlightedCommentIds.some( this.commentIsOnDOM )
				: this.commentIsOnDOM( startingCommentId );
			if ( isReady ) {
				setTimeout( () => this.scrollToComment(), 50 );
			}
			setTimeout( this.scrollWhenDOMReady, 100 );
		}
	};

	renderComment = ( commentId, commentsTree ) => {
		if ( ! commentId ) {
			return null;
		}

		return (
			<PostComment
				post={ this.props.post }
				commentsTree={ commentsTree }
				commentId={ commentId }
				key={ commentId }
				activeReplyCommentId={ this.props.activeReplyCommentId }
				onReplyClick={ this.onReplyClick }
				onReplyCancel={ this.onReplyCancel }
				commentText={ this.state.commentText }
				onUpdateCommentText={ this.onUpdateCommentText }
				onCommentSubmit={ this.onCommentSubmit }
				depth={ 0 }
				maxDepth={ this.props.maxDepth }
				disableRepliesAtMaxDepth={ this.props.preview }
				showNestingReplyArrow={ this.props.showNestingReplyArrow }
				shouldHighlightNew={ this.props.shouldHighlightNew }
				highlightedCommentIds={ this.props.highlightedCommentIds }
				collapsibleThreads={ this.props.collapsibleThreads }
				isInlineComment={ this.props.expandableView }
				onPreviewClick={ this.props.preview ? this.onOpenPostPageAtComments : undefined }
			/>
		);
	};

	renderCommentManageLink = () => {
		const { siteId, postId } = this.props;

		if ( ! siteId || ! postId ) {
			return null;
		}

		return (
			<Button
				className="comments__manage-comments-button"
				href={ `/comments/all/${ siteId }/${ postId }` }
				borderless
			>
				<Gridicon icon="chat" />
				<span>{ translate( 'Manage comments' ) }</span>
			</Button>
		);
	};

	onReplyClick = ( commentId ) => {
		this.setActiveReplyComment( commentId );
		recordAction( 'comment_reply_click' );
		recordGaEvent( 'Clicked Reply to Comment' );
		this.props.recordReaderTracksEvent(
			'calypso_reader_comment_reply_click',
			{
				comment_id: commentId,
				is_inline_comment: this.props.expandableView,
			},
			{ post: this.props.post }
		);
	};

	onReplyCancel = () => {
		this.setState( { commentText: null } );
		recordAction( 'comment_reply_cancel_click' );
		recordGaEvent( 'Clicked Cancel Reply to Comment' );
		this.props.recordReaderTracksEvent(
			'calypso_reader_comment_reply_cancel_click',
			{
				comment_id: this.props.activeReplyCommentId,
				is_inline_comment: this.props.expandableView,
			},
			{ post: this.props.post }
		);
		this.resetActiveReplyComment();
	};

	onOpenPostPageAtComments = () => {
		if ( ! this.props.openPostPageAtComments ) {
			return;
		}
		return this.props.openPostPageAtComments();
	};

	onUpdateCommentText = ( commentText ) => {
		this.setState( { commentText: commentText } );
	};

	setActiveReplyComment = ( commentId ) => {
		const siteId = this.props?.post?.site_ID;
		const postId = this.props?.post?.ID;

		if ( ! siteId || ! postId ) {
			return;
		}

		this.props.setActiveReply( {
			siteId,
			postId,
			commentId,
		} );
	};

	onCommentSubmit = () => {
		if ( this.props.preview ) {
			this.setState( { submittedReplyTo: this.props.activeReplyCommentId } );
		}
		this.resetActiveReplyComment();
	};

	resetActiveReplyComment = () => {
		this.setActiveReplyComment( null );
	};

	toggleExpanded = ( ev ) => {
		if ( this.props.expandableView ) {
			ev.stopPropagation();

			if ( ! this.props.isExpanded ) {
				recordAction( 'click_inline_comments_expand' );
				recordGaEvent( 'Clicked Inline Comments Expand' );
				recordTrackForPost( 'calypso_reader_inline_comments_expand_click', this.props.post );
			} else {
				this.maybeScrollToListTop();
			}

			this.props.toggleInlineCommentsExpanded( {
				streamKey: this.props.streamKey,
				siteId: this.props.siteId,
				postId: this.props.postId,
			} );
		}
	};

	maybeScrollToListTop = () => {
		if ( this.listRef.current ) {
			const listEle = this.listRef.current;
			const rect = listEle.getBoundingClientRect();
			const visualCutoff = this.props.fixedHeaderHeight || 0;
			if ( rect.top < visualCutoff ) {
				listEle.scrollIntoView( true );
				window.scrollBy( 0, -1 * visualCutoff );
			}
		}
	};

	renderCommentsList = (
		commentIds,
		displayedCommentsCount,
		actualCommentsCount,
		// In many cases commentsTreeToShow === commentsTreeAvailable. For inline comments in
		// collapsed view: commentsTreeToShow represents the tree shown in the collapsed view, while
		// commentsTreeAvailable represents the comments tree available for expanded view.
		commentsTreeToShow,
		commentsTreeAvailable
	) => {
		// Comments in trees may be less than actualCommentCount since we may filter pingbacks out of
		// the tree. We need to use commentsTreeAvailable to determine whether to show
		// expand/collapse toggle for inline comments, but actualCommentsCount to determine whether
		// to show the link to view all comments (including pingbacks) on the post page.
		const shouldShowViewMoreToggle =
			this.props.expandableView &&
			( displayedCommentsCount < this.getCommentsCount( commentsTreeAvailable.children ) ||
				this.props.isExpanded );
		const shouldShowLinkToFullPost =
			this.props.expandableView &&
			( this.props.isExpanded || ! shouldShowViewMoreToggle ) &&
			displayedCommentsCount < actualCommentsCount;

		const viewMoreText =
			! shouldShowViewMoreToggle && this.state.showExpandWhenOnlyComments
				? translate( 'Show more' )
				: translate( 'Show more comments' );

		let viewFewerText = translate( 'Show fewer comments' );
		if ( this.props.isExpanded ) {
			const { displayedCommentsCount: collapsedDisplayedCommentsCount } =
				this.getDisplayedCollapsedInlineComments( commentsTreeToShow );

			// If collapsing will not reduce the number of comments shown (only line-clamp them
			// visually), display 'View less' instead of 'View fewer comments'.
			if ( displayedCommentsCount === collapsedDisplayedCommentsCount ) {
				viewFewerText = translate( 'Show less' );
			}
		}

		return (
			<>
				<ol className="comments__list is-root">
					{ ( this.props.isOldestFirst ? commentIds : commentIds?.reverse() )?.map( ( commentId ) =>
						this.renderComment( commentId, commentsTreeToShow )
					) }
				</ol>
				{ ( shouldShowViewMoreToggle || this.state.showExpandWhenOnlyComments ) && (
					<Button
						compact
						borderless
						className="comments__toggle-expand"
						onClick={ this.toggleExpanded }
					>
						{ this.props.isExpanded ? viewFewerText : viewMoreText }
					</Button>
				) }
				{ shouldShowLinkToFullPost && (
					<Button
						compact
						borderless
						className="comments__open-post"
						onClick={ this.onOpenPostPageAtComments }
					>
						{ shouldShowViewMoreToggle && '• ' }
						{ translate( 'View more comments on the full post' ) }
					</Button>
				) }
			</>
		);
	};

	scrollToComment = () => {
		const { highlightedCommentIds } = this.props;
		// Lands on the first highlighted comment on the page, so reading down passes every one.
		const comment = highlightedCommentIds?.length
			? window.document.querySelector(
					highlightedCommentIds.map( ( id ) => `#comment-${ id }` ).join( ',' )
				)
			: window.document.getElementById( window.location.hash.substring( 1 ) );
		if ( ! comment ) {
			return;
		}
		comment.scrollIntoView();
		window.scrollBy( 0, -50 );
		this.hasScrolledToComment = true;
	};

	getCommentsCount = ( commentIds ) => {
		// we always count prevSum, children sum, and +1 for the current processed comment
		return commentIds.reduce(
			( prevSum, commentId ) =>
				prevSum + this.getCommentsCount( this.props.commentsTree?.[ commentId ]?.children ) + 1,
			0
		);
	};

	/**
	 * Gets comments for display
	 * @param {Array<number>} commentIds The top level commentIds to take from
	 * @param {number} numberToTake How many top level comments to take
	 * @returns {Object} that has the displayed comments + total displayed count including children
	 */
	getDisplayedComments = ( commentIds, numberToTake ) => {
		if ( ! commentIds ) {
			return null;
		}

		let displayedComments = [];
		if ( numberToTake ) {
			displayedComments = this.props.isOldestFirst
				? commentIds.slice( 0, numberToTake )
				: commentIds.slice( numberToTake * -1 );
		}

		return {
			displayedComments,
			displayedCommentsCount: this.getCommentsCount( displayedComments ),
		};
	};

	viewEarlierCommentsHandler = () => {
		const direction = this.props.commentsFetchingStatus.haveEarlierCommentsToFetch
			? 'before'
			: 'after';
		this.loadMoreCommentsHandler( direction );
	};

	viewLaterCommentsHandler = () => {
		const direction = this.props.commentsFetchingStatus.haveLaterCommentsToFetch
			? 'after'
			: 'before';
		this.loadMoreCommentsHandler( direction );
	};

	loadMoreCommentsHandler = ( direction ) => {
		const amountOfCommentsToTake = this.state.amountOfCommentsToTake + this.props.pageSize;

		this.setState( { amountOfCommentsToTake } );
		if ( direction === 'after' ) {
			this.props.fetchLaterComments();
		} else {
			this.props.fetchEarlierComments();
		}
	};

	handleFilterClick = ( commentsFilter ) => () => this.props.onFilterChange( commentsFilter );

	getDisplayedCollapsedInlineComments = ( commentsTree ) => {
		// Only take the most recent comment.
		const { preview, activeReplyCommentId } = this.props;
		const roots = preview
			? commentsTree.children.filter( ( id ) => {
					const comment = commentsTree[ id ].data;
					return (
						comment.status === 'approved' &&
						! comment.isPlaceholder &&
						getCommentPreviewText( comment )
					);
				} )
			: commentsTree.children;
		const lastComment =
			preview && roots.includes( activeReplyCommentId )
				? activeReplyCommentId
				: roots[ roots.length - 1 ];

		if ( ! lastComment ) {
			return {
				displayedComments: [],
				displayedCommentsCount: 0,
				commentsTreeToUse: commentsTree,
			};
		}

		// Setup a new comment tree to customize replies rendered.
		const newCommentTree = { children: [ lastComment ] };
		newCommentTree[ lastComment ] = {
			data: commentsTree[ lastComment ]?.data,
			children: [],
		};

		// Go through the children of the last comment to find replies by the current user.
		const authorReplies = commentsTree[ lastComment ]?.children.filter( ( replyId ) => {
			const reply = commentsTree[ replyId ]?.data;
			if ( preview && reply?.isPlaceholder ) {
				return true;
			}
			return (
				( ! preview || this.state.submittedReplyTo === lastComment ) &&
				reply?.author?.ID === this.props.currentUserId
			);
		} );

		// Add the latest reply of the current user to the comments children array and comment tree.
		if ( authorReplies?.length ) {
			const lastReply = authorReplies.pop();
			newCommentTree[ lastComment ].children.push( lastReply );
			newCommentTree[ lastReply ] = {
				data: commentsTree[ lastReply ].data,
				// Ensure no children since this is the last reply we want rendered.
				children: [],
			};
		}

		return {
			displayedComments: newCommentTree.children,
			// We will show all comments in the newCommentTree, subtract 1 for the children array.
			displayedCommentsCount: Object.keys( newCommentTree ).length - 1,
			commentsTreeToUse: newCommentTree,
		};
	};

	removePingAndTrackbacks = ( commentsTree ) => {
		const newTree = pickBy(
			commentsTree,
			( comment ) =>
				comment.data && comment.data.type !== 'pingback' && comment.data.type !== 'trackback'
		);
		// Ensure we add the new children array.
		newTree.children = commentsTree.children.filter( ( commentId ) => newTree[ commentId ] );
		return newTree;
	};

	render() {
		if ( ! this.props.commentsTree ) {
			return null;
		}

		const {
			post: { ID: postId, site_ID: siteId },
			commentsFilter,
			showFilters,
			commentCount,
			followSource,
			expandableView,
		} = this.props;

		const shouldShowFilters = showFilters && ! expandableView;

		const commentsTree = expandableView
			? this.removePingAndTrackbacks( this.props.commentsTree )
			: this.props.commentsTree;

		const { haveEarlierCommentsToFetch, haveLaterCommentsToFetch } =
			this.props.commentsFetchingStatus;

		const amountOfCommentsToTake = this.props.startingCommentId
			? Infinity
			: this.state.amountOfCommentsToTake;

		const isCollapsedInline = expandableView && ! this.props.isExpanded;

		const {
			displayedComments,
			displayedCommentsCount,
			commentsTreeToUse = commentsTree,
		} = isCollapsedInline
			? this.getDisplayedCollapsedInlineComments( commentsTree )
			: this.getDisplayedComments( commentsTree.children, amountOfCommentsToTake );

		if ( this.props.preview ) {
			return displayedComments.length ? (
				<ol className="comments__comment-list comments__list is-preview">
					{ this.renderComment( displayedComments[ 0 ], commentsTreeToUse ) }
				</ol>
			) : null;
		}

		// The inbox's form closes the thread; elsewhere it opens it.
		const formAfterThread = this.context;
		const rootForm = (
			<PostCommentFormRoot
				post={ this.props.post }
				commentsTree={ commentsTreeToUse }
				commentText={ this.state.commentText }
				onUpdateCommentText={ this.onUpdateCommentText }
				activeReplyCommentId={ this.props.activeReplyCommentId }
				isInlineComment={ this.props.expandableView }
			/>
		);

		// Note: we might show fewer comments than commentsCount because some comments might be
		// orphans (parent deleted/unapproved), that comment will become unreachable but still counted.
		const showViewMoreComments =
			! this.props.expandableView &&
			( commentsTree.children.length > amountOfCommentsToTake ||
				haveEarlierCommentsToFetch ||
				haveLaterCommentsToFetch ) &&
			displayedCommentsCount > 0;

		// If we're not yet fetched all comments from server, we can only rely on server's count.
		// once we got all the comments tree, we can calculate the count of reachable comments
		const actualCommentsCount =
			haveEarlierCommentsToFetch || haveLaterCommentsToFetch
				? commentCount
				: // Use commentsTree on props since 'commentsTree' var here may have pingbacks
					// filtered out above.
					this.getCommentsCount( this.props.commentsTree.children );

		const showConversationFollowButton =
			this.props.showConversationFollowButton && isConversationFollowable( this.props.post );

		const showManageCommentsButton =
			! expandableView && this.props.canUserModerateComments && commentCount > 0;

		const showSortControl = ! expandableView && actualCommentsCount > 1;

		return (
			<div
				className={ clsx( 'comments__comment-list', {
					'has-double-actions': showManageCommentsButton && showConversationFollowButton,
					'is-inline': expandableView,
					'is-collapsed': isCollapsedInline,
				} ) }
				ref={ this.listRef }
			>
				{ ( this.props.showCommentCount ||
					showSortControl ||
					showManageCommentsButton ||
					showConversationFollowButton ) && (
					<div className="comments__info-bar">
						<div className="comments__info-bar-title-links">
							{ this.props.showCommentCount && <CommentCount count={ actualCommentsCount } /> }
							<div className="comments__actions-wrapper">
								{ showSortControl && (
									<SelectControl
										__next40pxDefaultSize
										__nextHasNoMarginBottom
										size="compact"
										label={ translate( 'Sort by' ) }
										labelPosition="side"
										value={ this.props.sortOrder }
										options={ [
											{
												label: translate( 'Newest', { context: 'comment sort order' } ),
												value: 'newest',
											},
											{
												label: translate( 'Oldest', { context: 'comment sort order' } ),
												value: 'oldest',
											},
										] }
										onChange={ this.onSortOrderChange }
									/>
								) }
								{ showManageCommentsButton && this.renderCommentManageLink() }
								{ showConversationFollowButton && (
									<ConversationFollowButton
										className="comments__conversation-follow-button"
										siteId={ siteId }
										postId={ postId }
										post={ this.props.post }
										followSource={ followSource }
										followIcon={ ReaderFollowConversationIcon( { iconSize: 24 } ) }
										followingIcon={
											<Icon className="reader-following-conversation" icon={ published } />
										}
									/>
								) }
							</div>
						</div>
					</div>
				) }
				{ ! formAfterThread && rootForm }
				{ shouldShowFilters && (
					<SegmentedControl compact primary>
						<SegmentedControl.Item
							selected={ commentsFilter === 'all' }
							onClick={ this.handleFilterClick( 'all' ) }
						>
							{ translate( 'All' ) }
						</SegmentedControl.Item>
						<SegmentedControl.Item
							selected={ commentsFilter === 'approved' }
							onClick={ this.handleFilterClick( 'approved' ) }
						>
							{ translate( 'Approved', { context: 'comment status' } ) }
						</SegmentedControl.Item>
						<SegmentedControl.Item
							selected={ commentsFilter === 'unapproved' }
							onClick={ this.handleFilterClick( 'unapproved' ) }
						>
							{ translate( 'Pending', { context: 'comment status' } ) }
						</SegmentedControl.Item>
						<SegmentedControl.Item
							selected={ commentsFilter === 'spam' }
							onClick={ this.handleFilterClick( 'spam' ) }
						>
							{ translate( 'Spam', { context: 'comment status' } ) }
						</SegmentedControl.Item>
						<SegmentedControl.Item
							selected={ commentsFilter === 'trash' }
							onClick={ this.handleFilterClick( 'trash' ) }
						>
							{ translate( 'Trash', { context: 'comment status' } ) }
						</SegmentedControl.Item>
					</SegmentedControl>
				) }
				{ showViewMoreComments && this.props.startingCommentId && ! this.props.isOldestFirst && (
					<button className="comments__view-more" onClick={ this.viewLaterCommentsHandler }>
						{ translate( 'Load more comments (Showing %(shown)d of %(total)d)', {
							args: {
								shown: displayedCommentsCount,
								total: actualCommentsCount,
							},
						} ) }
					</button>
				) }
				{ this.renderCommentsList(
					displayedComments,
					displayedCommentsCount,
					actualCommentsCount,
					commentsTreeToUse,
					commentsTree
				) }
				{ showViewMoreComments && (
					<button
						className="comments__view-more comments__view-more-last"
						onClick={
							this.props.isOldestFirst
								? this.viewLaterCommentsHandler
								: this.viewEarlierCommentsHandler
						}
					>
						{ translate( 'Load more comments (Showing %(shown)d of %(total)d)', {
							args: {
								shown: displayedCommentsCount,
								total: actualCommentsCount,
							},
						} ) }
					</button>
				) }
				{ formAfterThread && rootForm }
			</div>
		);
	}
}

export default PostCommentList;
